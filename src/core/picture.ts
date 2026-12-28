import type Phaser from 'phaser';

/** Draws shapes once into a picture, which is much faster than redrawing them every frame. */
export function makePicture(
  scene: Phaser.Scene,
  name: string,
  width: number,
  height: number,
  paint: (art: Phaser.GameObjects.Graphics) => void,
): void {
  if (scene.textures.exists(name)) return;
  const art = scene.make.graphics({}, false);
  paint(art);
  art.generateTexture(name, width, height);
  art.destroy();
}

export type Ink = CanvasRenderingContext2D;

/** Like `makePicture`, with the browser's own drawing tools: gradients, slants and lettering. */
export function makeInkPicture(
  scene: Phaser.Scene,
  name: string,
  width: number,
  height: number,
  paint: (ink: Ink) => void,
): void {
  if (scene.textures.exists(name)) return;
  const picture = scene.textures.createCanvas(name, Math.ceil(width), Math.ceil(height));
  if (!picture) throw new Error(`The picture "${name}" could not be made`);
  paint(picture.getContext());
  picture.refresh();
}
