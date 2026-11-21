import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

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

const strawHat = (): THREE.Object3D => {
  const g = new THREE.Group();
  const straw = new THREE.MeshStandardMaterial({
    color: 0xe9c46a,
    roughness: 0.9,
  });
  const band = new THREE.MeshStandardMaterial({
    color: 0xd9534f,
    roughness: 0.8,
  });
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20),
    straw
  );
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.3, 0.3, 20),
    straw
  );
  crown.position.y = 0.18;
  const ribbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.305, 0.305, 0.08, 20),
    band
  );
  ribbon.position.y = 0.08;
  g.add(brim, crown, ribbon);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
};

/** An item scaled to sit in one stack slot (slot height h). */
export const itemObject = async (
  id: string,
  h: number
): Promise<THREE.Group> => {
  const w = h * 1.7;
  if (id === 'hat') return fit(strawHat(), { width: w * 0.9, height: h * 0.6 });
  if (id === 'mayor') {
    const body = await posedInstance('mayor', 'idle');
    const hat = fit(await instance('tophat'), { width: 0.32 });
    const g = new THREE.Group();
    const fb = fit(body, { height: 1 });
    g.add(fb);
    hat.position.y = (fb.userData.size?.y ?? 1) * 0.97;
    hat.rotation.y = 0.2;
    g.add(hat);
    return fit(g, { height: h * 1.25, width: w });
  }
  if (id === 'goose') {
    const goose = await instance('goose');
    return fit(goose, { height: h * 1.2, width: w });
  }
  const model = ITEM_MODEL[id] ?? 'food-apple';
  return fit(await instance(model), { width: w, height: h, depth: w });
};

/** An item as it waits on the board: big, upright, flat foods tilted up toward the camera. */
export const boardItem = async (id: string): Promise<THREE.Group> => {
  const base = await itemObject(id, 0.5);
  const size = base.userData.size;
  const g = new THREE.Group();
  if (
    size instanceof THREE.Vector3 &&
    size.y < Math.max(size.x, size.z) * 0.55
  ) {
    base.rotation.x = 0.95;
    base.position.z = -size.z * 0.15;
  }
  g.add(base);
  const out = fit(g, { height: 0.85, width: 0.95, depth: 0.95 });
  const s = out.userData.size;
  out.userData.top = s instanceof THREE.Vector3 ? s.y : 0.6;
  return out;
};
