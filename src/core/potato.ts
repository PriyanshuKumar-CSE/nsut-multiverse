import Phaser from 'phaser';
import { makePicture } from './picture';
import { SCREEN } from './screen';

const TEXTURE = 'core-potato';

type Draw = (
  renderer: unknown,
  source: Phaser.GameObjects.GameObject,
  camera: Phaser.Cameras.Scene2D.Camera,
  parent?: Phaser.GameObjects.Components.TransformMatrix,
) => void;

/** How Phaser draws a picture. Its own types leave these two out. */
interface Drawable {
  renderWebGL: Draw;
  renderCanvas: Draw;
}

function makePotato(scene: Phaser.Scene): Phaser.GameObjects.Image {
  makePicture(scene, TEXTURE, 64, 64, (art) => {
    art.fillStyle(0x8a5a2b).fillEllipse(32, 34, 50, 58);
    art.fillStyle(0xc68e4e).fillEllipse(31, 32, 45, 53);
    art.fillStyle(0x8a5a2b).fillCircle(18, 46, 3).fillCircle(44, 50, 2).fillCircle(46, 16, 2).fillCircle(24, 13, 2);
    art.fillStyle(0xffffff).fillCircle(23, 29, 7).fillCircle(41, 29, 7);
    art.fillStyle(0x1d1238).fillCircle(24, 31, 3).fillCircle(40, 31, 3).fillRect(26, 43, 12, 3);
  });
  return new Phaser.GameObjects.Image(scene, 0, 0, TEXTURE);
}

/**
 * Draws a potato wherever the sprite would be drawn, and returns a way to stop. Only the drawing
 * changes, so the Mission can still move, hide, resize, animate and tap its own sprite.
 */
export function drawAsPotato(sprite: Phaser.GameObjects.Sprite): () => void {
  const potato = makePotato(sprite.scene);
  const potatoDrawing = potato as unknown as Drawable;
  const copySprite = () =>
    potato
      .setPosition(sprite.x, sprite.y)
      .setOrigin(sprite.originX, sprite.originY)
      .setDisplaySize(sprite.displayWidth, sprite.displayHeight)
      .setRotation(sprite.rotation)
      .setFlip(sprite.flipX, sprite.flipY)
      .setAlpha(sprite.alpha)
      .setScrollFactor(sprite.scrollFactorX, sprite.scrollFactorY);

  // These hide the sprite's own drawing methods, which come back when these are deleted.
  const drawing = sprite as unknown as Partial<Drawable>;
  drawing.renderWebGL = (renderer, _sprite, camera, parent) => {
    camera.addToRenderList(sprite); // so that tapping it still works
    copySprite();
    potatoDrawing.renderWebGL(renderer, potato, camera, parent);
  };
  drawing.renderCanvas = (renderer, _sprite, camera, parent) => {
    camera.addToRenderList(sprite);
    copySprite();
    potatoDrawing.renderCanvas(renderer, potato, camera, parent);
  };
  return () => {
    delete drawing.renderWebGL;
    delete drawing.renderCanvas;
    potato.destroy();
  };
}

/** For a Mission with no player character. Returns a way to remove it. */
export function addCornerPotato(scene: Phaser.Scene): () => void {
  const potato = scene.add
    .existing(makePotato(scene))
    .setPosition(SCREEN.width - 60, SCREEN.height - 60)
    .setDisplaySize(96, 96)
    .setScrollFactor(0)
    .setDepth(1000);
  scene.tweens.add({ targets: potato, angle: { from: -12, to: 12 }, duration: 400, yoyo: true, repeat: -1 });
  return () => potato.destroy();
}
