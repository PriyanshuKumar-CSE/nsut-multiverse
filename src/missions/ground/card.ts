import Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture } from '../../core/avatar-art';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import type { AvatarId } from '../../core/player';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { TARGETS } from './cricket';
import type { MatchDay } from './logic';
import { HUD_DEPTH, thingPicture, type Thing } from './scenery';

interface Words {
  readonly kicker: string;
  readonly title: string;
  readonly goal: string;
  readonly keys: string;
  readonly touch: string;
  readonly thing: Thing;
}

const HINTS = [
  'Follow the arrow. Hit when the dot reaches green.',
  'A dog wants the ball. Avoid the blocked side.',
  'Football invasion! Watch for pace changes.',
] as const;

function wordsFor({ now, isDemo }: { now: MatchDay['now']; isDemo: boolean }): Words {
  const stage = (number: number) => (isDemo ? 'MATCH DAY' : `STAGE ${number} OF 3`);
  switch (now.sport) {
    case 'cricket':
      return {
        kicker: `${stage(1)}  •  CHASE ${now.chase + 1} OF ${now.chases}`,
        title: now.chase === 0 ? 'CRICKET' : 'TARGET REACHED!',
        goal: `${now.chase === 0 ? 'Score' : 'Next target:'} ${TARGETS[now.chase]} runs in 6 balls. ${HINTS[now.chase]}`,
        keys: 'Keys: ← Space → to hit. Press Up first for a power shot.',
        touch: 'Touch: tap a side to hit. Swipe up for a power shot.',
        thing: 'ball',
      };
    case 'football':
      return {
        kicker: stage(2),
        title: 'GOALKEEPER',
        goal: 'Save 3 of 5 penalties. Wait for the kick, and watch which way the ball moves.',
        keys: 'Keys: ← Space → to dive left, centre or right.',
        touch: 'Touch: tap that side. One dive for each shot.',
        thing: 'football',
      };
    case 'track':
      return {
        kicker: `${stage(3)}  •  YOU ARE THE WALL OF DWARKA`,
        title: 'TRACK STAR',
        goal: 'One lap. Grab 15 coins in 42 seconds. Bumps cost 1.5 s.',
        keys: 'Keys: hold ← → to steer, and Space to sprint.',
        touch: 'Touch: hold the buttons. You run by yourself.',
        thing: 'coin',
      };
  }
}

const PANEL = { width: 640, height: 300 } as const;

/** Says what to do before a sport or a chase. It closes by itself too. */
export class SportCard extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, now: MatchDay['now'], { avatar, isDemo, onClose }: { avatar: AvatarId; isDemo: boolean; onClose: () => void }) {
    super(scene, SCREEN.width / 2, 268);
    const { kicker, title, goal, keys, touch, thing } = wordsFor({ now, isDemo });
    const [left, top] = [-PANEL.width / 2, -PANEL.height / 2];
    const back = scene.add
      .graphics()
      .fillStyle(COLOURS.panelEdge).fillRoundedRect(left, top + 6, PANEL.width, PANEL.height, 20)
      .fillStyle(COLOURS.panel).fillRoundedRect(left, top, PANEL.width, PANEL.height, 20)
      .fillStyle(0x74b066).fillEllipse(left + 104, 88, 168, 40);
    const player = scene.add.image(left + 100, 92, avatarPicture(scene, avatar, { size: 2.6 })).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    const prop = scene.add.image(left + 164, 74, thingPicture(scene, thing));
    prop.setScale(46 / prop.height);
    const x = left + 200;
    const wide = PANEL.width - 224;
    this.add([
      back, player, prop,
      addText(scene, x, top + 18, kicker, { size: 15, colour: COLOURS.mint, spacing: 1, fit: wide }),
      addText(scene, x, top + 38, title, { size: 38, colour: COLOURS.yellow, isHeading: true, fit: wide }),
      addText(scene, x, top + 90, goal, { size: 19, wrap: wide }),
      addText(scene, x, top + 150, `${keys}\n${touch}`, { size: 15, colour: COLOURS.faded, wrap: wide }),
      new Button(scene, { x: x + 104, y: top + 256, width: 200, height: 52, label: 'Play  (Enter)', isMain: true, onPress: onClose }),
    ]);
    if (now.sport === 'cricket') {
      const bat = scene.add.image(left + 142, 66, thingPicture(scene, 'bat')).setOrigin(0.5, 0.06).setScale(0.62).setAngle(-155);
      this.addAt(bat, 2);
    }
    this.setDepth(HUD_DEPTH + 20);
    scene.add.existing(this);
  }
}
