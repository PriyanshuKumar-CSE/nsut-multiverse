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
