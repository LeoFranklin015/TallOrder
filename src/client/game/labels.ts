import * as THREE from 'three';

type LabelOpts = {
  bg?: string;
  fg?: string;
  border?: string;
  font?: number;
  padX?: number;
  round?: boolean;
};

/** Canvas-texture sprite used for value coins, signs and floating text. */
export const labelSprite = (
  text: string,
  worldHeight: number,
  o: LabelOpts = {}
): THREE.Sprite => {
  const font = o.font ?? 64;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const sprite = new THREE.Sprite();
  if (!g) return sprite;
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
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  sprite.material = new THREE.SpriteMaterial({
    map: tex,
    depthWrite: false,
    transparent: true,
  });
  sprite.scale.set((worldHeight * c.width) / c.height, worldHeight, 1);
  sprite.renderOrder = 10;
  return sprite;
};

export const disposeSprite = (s: THREE.Sprite) => {
  s.material.map?.dispose();
  s.material.dispose();
};
