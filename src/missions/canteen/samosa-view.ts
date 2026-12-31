import type Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import type { AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { Tag } from '../../core/tag';
import { drawExpression } from './customer';
import type { Hint } from './hud';
import type { CanteenState } from './logic';
import { LAYER, STUDENTS, WORKTOP_TOP, itemPicture, studentPicture, worktopPicture } from './pictures';

const MIDDLE = SCREEN.width / 2;
/** Both sides start at the ends of the counter and race to the samosa. */
const PLAYER = { from: 96, to: 382, feet: 268, size: 2.4 } as const;
const CROWD = { from: 800, to: 590, apart: 74, feet: 246 } as const;
const BAR = { left: 90, width: 780, y: 378, height: 46 } as const;

/** Stage 3: the player and the crowd come from both sides, and a marker slides along a bar. */
export class SamosaView {
  readonly #scene: Phaser.Scene;
  readonly #player: Phaser.GameObjects.Sprite;
  readonly #avatar: AvatarId;
  readonly #parts: Phaser.GameObjects.GameObject[];
  readonly #samosa: Phaser.GameObjects.Image;
  readonly #samosaSize: number;
  readonly #crowd: readonly { person: Phaser.GameObjects.Container; face: Phaser.GameObjects.Graphics }[];
  readonly #zone: Phaser.GameObjects.Graphics;
  readonly #zoneWords: Tag;
  readonly #marker: Phaser.GameObjects.Graphics;
  readonly #crowdWords: Tag;
  readonly #grab: Button;
  #seconds = 0;
  #drawn = '';
  #isUpset?: boolean;

  constructor(scene: Phaser.Scene, player: Phaser.GameObjects.Sprite, avatar: AvatarId, onGrab: () => void) {
    this.#scene = scene;
    this.#avatar = avatar;
    this.#player = player.setTexture(avatarPicture(scene, avatar, { size: PLAYER.size * 2 })).setScale(0.5).setPosition(PLAYER.from, PLAYER.feet).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y).setDepth(LAYER.crowd + 6).setAlpha(1);
    this.#crowd = STUDENTS.map((student, index) => {
      const face = scene.add.graphics().setScale(1.05);
      drawExpression(face, 'impatient');
      const body = scene.add.image(0, 0, studentPicture(scene, student)).setScale(0.53);
      const person = scene.add.container(CROWD.from + index * CROWD.apart, CROWD.feet - 68, [body, face]).setDepth(LAYER.crowd + STUDENTS.length - index);
      return { person, face };
    });
    const glow = scene.add.graphics().setDepth(LAYER.onCounter);
    for (const [size, alpha] of [[96, 0.16], [76, 0.2], [58, 0.26]] as const) glow.fillStyle(0xffe9a8, alpha).fillEllipse(MIDDLE, 256, size * 2, size * 0.8);
    this.#samosa = scene.add.image(MIDDLE, 222, itemPicture('samosa')).setDisplaySize(132, 132).setDepth(LAYER.onCounter);
    this.#samosaSize = this.#samosa.scale;
    this.#crowdWords = new Tag(scene, 846, 296, { size: 15 }).setDepth(LAYER.bubble);

    const worktop = scene.add.image(0, WORKTOP_TOP, worktopPicture(scene)).setOrigin(0).setDepth(LAYER.worktop);
    const { left, width, y, height } = BAR;
    const rail = scene.add.graphics().setDepth(LAYER.worktop + 1);
    rail
      .fillStyle(COLOURS.panelEdge).fillRoundedRect(left - 12, y - height / 2 - 8, width + 24, height + 22, 16)
      .fillStyle(COLOURS.panel).fillRoundedRect(left - 12, y - height / 2 - 8, width + 24, height + 16, 16)
      .fillStyle(COLOURS.quiet).fillRoundedRect(left, y - height / 2, width, height, 10);
    this.#zone = scene.add.graphics().setDepth(LAYER.worktop + 2);
    this.#zoneWords = new Tag(scene, 0, y, { size: 17, fill: 0x2f6b4a }).say('GRAB').setDepth(LAYER.worktop + 3);
    this.#marker = scene.add.graphics().setDepth(LAYER.worktop + 4).setY(y);
    this.#marker
      .fillStyle(COLOURS.deep).fillRoundedRect(-9, -34, 18, 68, 7)
      .fillStyle(COLOURS.yellow).fillRoundedRect(-6, -31, 12, 62, 5)
      .fillTriangle(-13, -44, 13, -44, 0, -28);
    // A tap anywhere is a grab.
    const anywhere = scene.add.zone(MIDDLE, 300, SCREEN.width, 480).setInteractive().on('pointerdown', onGrab);
    this.#grab = new Button(scene, { x: MIDDLE, y: 474, width: 460, height: 76, label: '', textSize: 28, isMain: true, onPress: onGrab }).setDepth(LAYER.worktop + 5);
    this.#parts = [...this.#crowd.map(({ person }) => person), glow, this.#samosa, this.#crowdWords, worktop, rail, this.#zone, this.#zoneWords, this.#marker, anywhere, this.#grab];
  }

  draw({ boss }: CanteenState, seconds: number): void {
    this.#seconds += seconds;
    const share = Math.min(1, seconds * 6);
    const playerX = PLAYER.from + ((PLAYER.to - PLAYER.from) * boss.playerGrabs) / boss.grabsRequired;
    const isWalking = playerX - this.#player.x > 3;
    this.#player.x += (playerX - this.#player.x) * share;
    this.#player.setTexture(avatarPicture(this.#scene, this.#avatar, { size: PLAYER.size * 2, step: walkingStep(this.#seconds * 1000, isWalking) }));

    const front = CROWD.from + (CROWD.to - CROWD.from) * boss.crowdProgress;
    const isClose = boss.crowdProgress > 0.7;
    this.#crowd.forEach(({ person }, index) => {
      person.x += (front + index * CROWD.apart - person.x) * share;
      person.y = CROWD.feet - 68 - Math.abs(Math.sin(this.#seconds * (isClose ? 9 : 5) + index * 1.7)) * (isClose ? 9 : 5);
    });
    if (isClose !== this.#isUpset) {
      this.#isUpset = isClose;
      for (const { face } of this.#crowd) drawExpression(face, isClose ? 'cheer' : 'impatient');
    }
    this.#crowdWords.say(`Crowd ${Math.round(boss.crowdProgress * 100)}%`, isClose ? 0x9b2f22 : COLOURS.deep);

    const { left, width, y, height } = BAR;
    this.#marker.x = left + boss.markerPos * width;
    const isInside = boss.markerPos >= boss.zoneStart && boss.markerPos <= boss.zoneEnd;
    const now = `${boss.zoneStart}|${isInside}|${boss.waitingFor}`;
    if (now === this.#drawn) return;
    this.#drawn = now;
    const [start, wide] = [left + boss.zoneStart * width, (boss.zoneEnd - boss.zoneStart) * width];
    this.#zone.clear().fillStyle(0x3d9c80).fillRoundedRect(start, y - height / 2, wide, height, 8).fillStyle(COLOURS.mint).fillRoundedRect(start + 3, y - height / 2 + 3, wide - 6, height - 6, 6);
    this.#zoneWords.setX(start + wide / 2);
    const words = { start: 'Get ready...', hit: 'Got it!', miss: 'Missed!' };
    this.#grab.setLabel(boss.waitingFor ? words[boss.waitingFor] : 'GRAB  (Space)').setAlpha(boss.waitingFor ? 0.75 : 1).setSelected(isInside && !boss.waitingFor);
  }

  bounce(): void {
    this.#scene.tweens.add({ targets: this.#samosa, scale: { from: this.#samosaSize * 1.2, to: this.#samosaSize }, duration: 280, ease: 'Back.out' });
  }

  destroy(): void {
    this.#scene.tweens.killTweensOf(this.#samosa);
    for (const part of this.#parts) part.destroy();
  }
}

export function samosaHint({ boss }: CanteenState): Hint {
  if (boss.waitingFor === 'miss') return { words: 'Missed! The crowd steps closer', mood: 'bad' };
  if (boss.waitingFor === 'hit') return { words: `${boss.playerGrabs} of ${boss.grabsRequired}. The next one is faster`, mood: 'good' };
  return { words: `Press when the marker is in the green zone, ${boss.grabsRequired} times, before the crowd gets there`, mood: 'plain' };
}
