import * as THREE from 'three';

type LabelOpts = {
  bg?: string;
  fg?: string;
  border?: string;
  font?: number;
  padX?: number;
  round?: boolean;
};

const drawLabel = (text: string, o: LabelOpts): HTMLCanvasElement => {
  const font = o.font ?? 64;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  if (!g) return c;
  g.font = `600 ${font}px Fredoka, Nunito, sans-serif`;
  const tw = g.measureText(text).width;
  const padX = o.padX ?? font * 0.45;
  const h = font * 1.5;
  const w = o.round ? h : Math.ceil(tw + padX * 2);
  c.width = w + 8;
  c.height = h + 8;
  g.font = `600 ${font}px Fredoka, Nunito, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (o.bg) {
    g.fillStyle = o.bg;
    g.strokeStyle = o.border ?? '#3B2F2A';
    g.lineWidth = 6;
    g.beginPath();
    if (o.round) g.arc(c.width / 2, c.height / 2, h / 2, 0, Math.PI * 2);
    else g.roundRect(4, 4, w, h, h / 2.4);
    g.fill();
    g.stroke();
  } else {
    g.strokeStyle = o.border ?? '#3B2F2A';
    g.lineWidth = font * 0.18;
    g.lineJoin = 'round';
    g.strokeText(text, c.width / 2, c.height / 2 + font * 0.05);
  }
  g.fillStyle = o.fg ?? '#3B2F2A';
  g.fillText(text, c.width / 2, c.height / 2 + font * 0.05);
  return c;
};

const textureOf = (c: HTMLCanvasElement) => {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

/** Canvas-texture sprite used for value coins, signs and floating text. */
export const labelSprite = (
  text: string,
  worldHeight: number,
  o: LabelOpts = {}
): THREE.Sprite => {
  const c = drawLabel(text, o);
  const sprite = new THREE.Sprite();
  const tex = textureOf(c);
  sprite.material = new THREE.SpriteMaterial({
    map: tex,
    depthWrite: false,
    transparent: true,
  });
  sprite.scale.set((worldHeight * c.width) / c.height, worldHeight, 1);
  sprite.renderOrder = 10;
  return sprite;
};

/** The same label painted flat on the ground, facing up. */
export const flatLabel = (
  text: string,
  worldHeight: number,
  o: LabelOpts = {}
): THREE.Mesh => {
  const c = drawLabel(text, o);
  const geo = new THREE.PlaneGeometry(
    (worldHeight * c.width) / c.height,
    worldHeight
  );
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textureOf(c),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 3;
  return m;
};

export const disposeSprite = (s: THREE.Sprite) => {
  s.material.map?.dispose();
  s.material.dispose();
};
