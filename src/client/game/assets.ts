import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MAP_ITEMS } from '../../shared/maps';
import { crateTint, isFragile } from './crates';
import { flatLabel } from './labels';

export type Model = {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
};

const loader = new GLTFLoader();
const cache = new Map<string, Promise<Model>>();

export const loadModel = (name: string): Promise<Model> => {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`/models/${name}.glb`).then((g) => {
      g.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          // some exported packs flag materials as metal, which renders black without an env map
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            if (m instanceof THREE.MeshStandardMaterial) m.metalness = 0;
        }
      });
      return { scene: g.scene, animations: g.animations };
    });
    cache.set(name, p);
  }
  return p;
};

export const instance = async (name: string): Promise<THREE.Object3D> =>
  cloneSkinned((await loadModel(name)).scene);

/** A skinned model frozen in one frame of a clip, so characters don't stand in a T-pose. */
export const posedInstance = async (
  name: string,
  clipSuffix: string,
  at = 0.3
): Promise<THREE.Object3D> => {
  const m = await loadModel(name);
  const root = cloneSkinned(m.scene);
  const clip =
    m.animations.find((a) => a.name.endsWith(clipSuffix)) ?? m.animations[0];
  if (clip) {
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    mixer.update(at);
  }
  root.updateMatrixWorld(true);
  return root;
};

export const skinnedInstance = async (
  name: string
): Promise<{ root: THREE.Object3D; animations: THREE.AnimationClip[] }> => {
  const m = await loadModel(name);
  return { root: cloneSkinned(m.scene), animations: m.animations };
};

/** Wraps an object so its bounding box bottom sits at y=0, centered in x/z, scaled to fit. */
export const fit = (
  obj: THREE.Object3D,
  opts: { width?: number; height?: number; depth?: number }
): THREE.Group => {
  const g = new THREE.Group();
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const size = box.getSize(new THREE.Vector3());
  const scales: number[] = [];
  if (opts.width !== undefined)
    scales.push(opts.width / Math.max(size.x, 1e-6));
  if (opts.depth !== undefined)
    scales.push(opts.depth / Math.max(size.z, 1e-6));
  if (opts.height !== undefined)
    scales.push(opts.height / Math.max(size.y, 1e-6));
  const s = scales.length ? Math.min(...scales) : 1;
  const center = box.getCenter(new THREE.Vector3());
  obj.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
  const inner = new THREE.Group();
  inner.add(obj);
  inner.scale.setScalar(s);
  g.add(inner);
  g.userData.size = size.multiplyScalar(s);
  return g;
};

/** Gives an object its own materials so tinting one instance does not affect others. */
export const ownMaterials = (
  obj: THREE.Object3D
): THREE.MeshStandardMaterial[] => {
  const mats: THREE.MeshStandardMaterial[] = [];
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const list = Array.isArray(o.material) ? o.material : [o.material];
      const cloned = list.map((m) => {
        const c = m.clone();
        if (c instanceof THREE.MeshStandardMaterial) mats.push(c);
        return c;
      });
      o.material = Array.isArray(o.material)
        ? cloned
        : (cloned[0] ?? o.material);
    }
  });
  return mats;
};

export const ITEM_MODEL: Record<string, string> = {
  mayor: 'mayor',
  goose: 'goose',
  cake: 'food-cake-birthday',
  pie: 'food-pie',
  melon: 'food-watermelon',
  cheese: 'food-cheese',
  milk: 'food-carton',
  jam: 'food-honey',
  bread: 'food-loaf',
  egg: 'food-egg',
  fish: 'food-fish',
  apple: 'food-apple',
  boot: 'boots',
};

export const ITEM_LABEL: Record<string, string> = {
  mayor: 'the mayor',
  goose: 'the goose',
  cake: 'the cake',
  pie: 'the pie',
  melon: 'the melon',
  cheese: 'the cheese',
  milk: 'the milk',
  jam: 'the jam',
  bread: 'the bread',
  egg: 'the eggs',
  fish: 'the fish',
  hat: 'the straw hat',
  apple: 'the apple',
  boot: 'the boot',
};

/** A wooden crate of height h, tinted by value, with its value painted on every side. */
export const crateObject = async (
  value: number,
  fragile: boolean,
  h: number
): Promise<THREE.Group> => {
  const out = new THREE.Group();
  const panel = new THREE.MeshStandardMaterial({
    color: crateTint(value, fragile),
    roughness: 0.85,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: 0x8a5a33,
    roughness: 0.9,
  });
  const core = new THREE.Mesh(
    new THREE.BoxGeometry(h * 0.94, h * 0.94, h * 0.94),
    panel
  );
  core.position.y = h / 2;
  out.add(core);
  const t = h * 0.13;
  const bar = (
    w: number,
    hh: number,
    d: number,
    x: number,
    y: number,
    z: number
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), wood);
    m.position.set(x, y, z);
    out.add(m);
  };
  const e = (h - t) / 2;
  for (const a of [-e, e])
    for (const c of [-e, e]) {
      bar(h, t, t, 0, h / 2 + a, c);
      bar(t, h, t, a, h / 2, c);
      bar(t, t, h, a, h / 2 + c, 0);
    }
  out.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  out.userData.size = new THREE.Vector3(h, h, h);
  const sz = new THREE.Vector3(h, h, h);
  for (let k = 0; k < 4; k++) {
    const side = new THREE.Group();
    const label = flatLabel(
      fragile && k % 2 === 0 ? 'FRAGILE' : String(value),
      fragile && k % 2 === 0 ? h * 0.28 : h * 0.52,
      {
        bg: fragile ? '#FFF6E5' : value >= 4 ? '#FFF1C2' : '#FFF6E5',
        border: fragile ? '#9E2A22' : '#3B2F2A',
        fg: fragile ? '#9E2A22' : '#3B2F2A',
        round: !(fragile && k % 2 === 0),
        font: 72,
      }
    );
    label.rotation.x = Math.PI / 2;
    label.position.set(0, sz.y / 2, sz.z * 0.47 + 0.004);
    side.add(label);
    side.rotation.y = (k * Math.PI) / 2;
    out.add(side);
  }
  return out;
};

/** An item scaled to sit in one stack slot (slot height h). Every item is a crate. */
export const itemObject = async (
  id: string,
  h: number,
  value = MAP_ITEMS[id] ?? 1
): Promise<THREE.Group> => crateObject(value, isFragile(id), h);

/** An item as it waits on the board. */
export const boardItem = async (
  id: string,
  value: number
): Promise<THREE.Group> => {
  const out = await itemObject(id, 0.52, value);
  const s = out.userData.size;
  out.userData.top = s instanceof THREE.Vector3 ? s.y : 0.52;
  return out;
};
