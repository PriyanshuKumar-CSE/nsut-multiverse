import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { avatarBack } from '../../core/avatar-back';
import { COLOURS } from '../../core/look';
import type { AvatarId } from '../../core/player';
import { addHeading, addText } from '../../core/text';
import { Tag } from '../../core/tag';
import { makeRoof } from './pictures';

const DEPTH = 940;
const SIZE = 2.7;
const [DOOR, SPOT] = [{ x: 128, y: 418 }, { x: 446, y: 470 }] as const;
const WALK_MS = 1250;

/** The ending: out of the hut, and nobody is checking anything up here. Returns the player's new sprite, and a way to move it. */
export function showRoof(scene: Phaser.Scene, avatar: AvatarId): { player: Phaser.GameObjects.Sprite; draw: (ms: number) => void } {
  const add = <Thing extends Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Triangle>(thing: Thing, depth: number): Thing =>
    thing.setScrollFactor(0).setDepth(DEPTH + depth) as Thing;
  add(scene.add.image(0, 0, makeRoof(scene)).setOrigin(0), 0);
  const player = add(scene.add.sprite(DOOR.x, DOOR.y, avatarPicture(scene, avatar, { size: SIZE })), 2).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);

  const plane = add(scene.add.triangle(SPOT.x + 40, SPOT.y - 130, 0, 12, 46, 0, 14, 26, COLOURS.cream).setStrokeStyle(2, COLOURS.deep), 1).setVisible(false);
  scene.tweens.add({ targets: plane, x: 1030, y: 70, angle: -20, duration: 2400, delay: WALK_MS + 650, ease: 'Sine.easeIn', onStart: () => plane.setVisible(true) });

  const title = add(addHeading(scene, 74, 'THE ROOF!', { size: 84, colour: COLOURS.yellow }), 3);
  const line = add(addText(scene, 62, 162, 'The Attendance Police don’t do stairs.', { size: 22 }), 3);
  scene.tweens.add({ targets: title, scale: { from: 0.3, to: 1 }, duration: 420, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: line, alpha: { from: 0, to: 1 }, duration: 400, delay: 500 });

  // Somebody else has been waiting to come up here.
  const ghost = add(scene.add.image(566, 466, 'blocks-ghost').setOrigin(0.5, 1).setScale(0.52).setAlpha(0), 2);
  const words = new Tag(scene, 572, 284, { size: 18, fill: COLOURS.cream, colour: COLOURS.deep, height: 32 });
  words.setScrollFactor(0, 0, true).setDepth(DEPTH + 3);
  words.say(undefined);

  const draw = (ms: number) => {
    const since = ms - WALK_MS - 900;
    ghost.setAlpha(Math.max(0, Math.min(0.9, since / 600))).setY(466 + Math.sin(ms / 330) * 6);
    words.say(since > 700 ? 'Same, bhai. Batch of 1998.' : undefined);
    const part = Math.min(1, ms / WALK_MS);
    const isWalking = part < 1;
    player.setPosition(DOOR.x + (SPOT.x - DOOR.x) * part, DOOR.y + (SPOT.y - DOOR.y) * Math.min(1, part * 1.6));
    if (isWalking) player.setTexture(avatarPicture(scene, avatar, { step: walkingStep(ms, true), size: SIZE }));
    else if (ms < WALK_MS + 500) player.setTexture(avatarPicture(scene, avatar, { size: SIZE }));
    else player.setTexture(avatarBack(scene, avatar, { size: SIZE })); // looking at the moon
  };
  return { player, draw };
}
