import Phaser from 'phaser';
import { SCREEN } from './screen';

const REST = { x: 110, y: SCREEN.height - 110 } as const;
const BASE_RADIUS = 60;
const KNOB_RADIUS = 28;
const DEAD_ZONE = 10;

/**
 * Walking by arrow keys, WASD or an on-screen thumbstick. Call it once in create().
 * It returns a function that gives the direction, from no movement (0) to full speed (1).
 */
export function addMovement(scene: Phaser.Scene): () => Phaser.Math.Vector2 {
  const keyboard = scene.input.keyboard;
  const [up, w, down, s, left, a, right, d] = ['UP', 'W', 'DOWN', 'S', 'LEFT', 'A', 'RIGHT', 'D'].map(
    (name) => keyboard?.addKey(name),
  );
  const stick = addThumbstick(scene);

  return () => {
    const held = (...keys: (Phaser.Input.Keyboard.Key | undefined)[]) =>
      Number(keys.some((key) => key?.isDown));
    const byKeys = new Phaser.Math.Vector2(held(right, d) - held(left, a), held(down, s) - held(up, w));
    return (byKeys.lengthSq() > 0 ? byKeys : stick.clone()).limit(1);
  };
}

/** The stick rests in the corner and jumps to wherever the player touches. */
function addThumbstick(scene: Phaser.Scene): Phaser.Math.Vector2 {
  const direction = new Phaser.Math.Vector2();
  const isTouch = scene.sys.game.device.input.touch;
  const base = scene.add.circle(REST.x, REST.y, BASE_RADIUS, 0xffffff, 0.2).setStrokeStyle(3, 0xffffff, 0.6);
  const knob = scene.add.circle(REST.x, REST.y, KNOB_RADIUS, 0xffffff, 0.6);
  for (const part of [base, knob]) part.setScrollFactor(0).setDepth(1000).setVisible(isTouch);

  let finger: number | undefined;
  scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    if (finger !== undefined || !pointer.wasTouch) return;
    finger = pointer.id;
    base.setPosition(pointer.x, pointer.y);
    knob.setPosition(pointer.x, pointer.y);
  });
  scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
    if (pointer.id !== finger) return;
    const pull = new Phaser.Math.Vector2(pointer.x - base.x, pointer.y - base.y);
    const reach = pull.clone().limit(BASE_RADIUS);
    knob.setPosition(base.x + reach.x, base.y + reach.y);
    if (pull.length() < DEAD_ZONE) direction.reset();
    else direction.copy(reach).scale(1 / BASE_RADIUS);
  });
  const release = (pointer: Phaser.Input.Pointer) => {
    if (pointer.id !== finger) return;
    finger = undefined;
    direction.reset();
    base.setPosition(REST.x, REST.y);
    knob.setPosition(REST.x, REST.y);
  };
  scene.input.on('pointerup', release);
  scene.input.on('pointerupoutside', release);

  return direction;
}
