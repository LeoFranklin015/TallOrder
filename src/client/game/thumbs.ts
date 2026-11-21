import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { fit, instance, itemObject, posedInstance } from './assets';

export type ThumbKey = string;

const builders: Record<string, () => Promise<THREE.Object3D>> = {
  'twist:bridge': async () => fit(await instance('bridge_wood'), { width: 1 }),
  'twist:bridges': async () => fit(await instance('bridge_wood'), { width: 1 }),
  'twist:goose': async () => fit(await instance('goose'), { height: 1 }),
  'twist:bird': async () => fit(await instance('pigeon'), { height: 1 }),
  'twist:stall': async () =>
    fit(await instance('town-stall-red'), { height: 1 }),
  farmer: async () => fit(await posedInstance('farmer', 'Idle'), { height: 1 }),
  donkey: async () => fit(await posedInstance('donkey', 'Idle'), { height: 1 }),
};

let renderer: THREE.WebGLRenderer | null = null;
const cache = new Map<string, string>();

const getRenderer = (size: number) => {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  return renderer;
};

/** Renders a 3D model to a transparent PNG data URL, so HTML chips use the same art as the board. */
export const thumb = async (key: ThumbKey, size = 128): Promise<string> => {
  const hit = cache.get(`${key}@${size}`);
  if (hit) return hit;
  const build =
    builders[key] ?? (async () => itemObject(key.replace(/^item:/, ''), 1));
  const obj = await build();
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6e5, 0x8a6a4a, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  scene.add(obj);
  obj.traverse((o) => (o.frustumCulled = false));
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const center = box.getCenter(new THREE.Vector3());
  const sz = box.getSize(new THREE.Vector3());
  let radius = Math.max(sz.x, sz.y, sz.z) * 0.62;
  // portrait crop: head and shoulders
  if (key === 'farmer') {
    center.y = box.max.y - sz.y * 0.22;
    radius = sz.y * 0.26;
  }
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const dist = radius / Math.tan(THREE.MathUtils.degToRad(15));
  const dir = new THREE.Vector3(0.55, 0.55, 1).normalize();
  if (
    key === 'farmer' ||
    key === 'donkey' ||
    key === 'twist:goose' ||
    key === 'twist:bird'
  )
    dir.set(0.35, 0.25, 1).normalize();
  cam.position.copy(center).addScaledVector(dir, dist);
  cam.lookAt(center);
  const r = getRenderer(size);
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  cache.set(`${key}@${size}`, url);
  return url;
};

export const thumbs = async (
  keys: ThumbKey[],
  size = 128
): Promise<Record<string, string>> => {
  const out: Record<string, string> = {};
  for (const k of keys) {
    try {
      out[k] = await thumb(k, size);
    } catch (e) {
      console.warn('thumb failed', k, e);
    }
  }
  return out;
};

export const useThumb = (key: string, size = 160) => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void thumb(key, size)
      .then((u) => live && setUrl(u))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key, size]);
  return url;
};
