import Phaser from 'phaser';
import { DIMENSIONS, type Dimension } from './dimensions';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import { missions } from './missions';
import { playerProgress } from './player-progress';
import type { Progress } from './progress';
import { MENU_COLUMNS } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

type Page = 'cards' | 'titles';

interface CollectionData {
  /** Where the player was standing in the Hub. */
  at: { x: number; y: number };
  page?: Page;
}

const COLUMN_X = [170, 480, 790] as const;
const CARD = { width: 296, height: 116, picture: 88 } as const;
const TITLE_ROWS = 11;

const pictureKey = (mission: MissionInfo) => `card:${mission.id}`;

/** Shows the Character Cards and Titles the player has unlocked. */
export class CollectionScene extends Phaser.Scene {
  constructor() {
    super('collection');
  }

  preload(): void {
    const { won } = playerProgress.read();
    for (const mission of missions) {
      const needed = won.includes(mission.id) && !this.textures.exists(pictureKey(mission));
      if (needed) this.load.image(pictureKey(mission), mission.card.image);
    }
  }

  create({ at, page = 'cards' }: CollectionData): void {
    const progress = playerProgress.read();
    if (page === 'cards') this.showCards(progress);
    else this.showTitles(progress);

    const other: Page = page === 'cards' ? 'titles' : 'cards';
    addMenu(this, [
      {
        label: other === 'titles' ? 'See Titles' : 'See Cards',
        x: MENU_COLUMNS.left,
        y: 495,
        onChoose: () => this.scene.start('collection', { at, page: other }),
      },
      {
        label: 'Back to campus',
        x: MENU_COLUMNS.right,
        y: 495,
        onChoose: () => this.scene.start('hub', { at }),
      },
    ]);
    showing(this, { scene: `collection:${page}` });
  }

  private showCards({ won }: Progress): void {
    const unlocked = missions.filter(({ id }) => won.includes(id));
    const count = DIMENSIONS.filter(({ id }) => unlocked.some((mission) => mission.id === id)).length;
    addCentredText(this, 40, `CHARACTER CARDS ${count}/${DIMENSIONS.length}`, 34, '#ffd84d');

    DIMENSIONS.forEach((dimension, index) => {
      const x = COLUMN_X[index % 3] ?? 0;
      const y = 138 + Math.floor(index / 3) * 126;
      this.showCard(x, y, dimension, unlocked.find(({ id }) => id === dimension.id));
    });
  }

  /** Without a Mission, the Card is still locked. */
  private showCard(x: number, y: number, dimension: Dimension, mission?: MissionInfo): void {
    this.add
      .rectangle(x, y, CARD.width, CARD.height, mission ? 0x3b1f7a : 0x241545)
      .setStrokeStyle(3, mission ? dimension.colour : 0x55467a);

    const pictureX = x - CARD.width / 2 + 14 + CARD.picture / 2;
    if (mission) {
      this.add.image(pictureX, y, pictureKey(mission)).setDisplaySize(CARD.picture, CARD.picture);
    } else {
      this.add
        .text(pictureX, y, '?', { fontFamily: 'monospace', fontSize: '60px', color: '#8f80b8' })
        .setOrigin(0.5);
    }

    const name = mission ? mission.card.name : dimension.sign;
    const line = mission ? mission.card.line : 'Win its Mission to unlock';
    const words = { fontFamily: 'monospace', wordWrap: { width: CARD.width - CARD.picture - 36 } };
    const heading = this.add.text(pictureX + CARD.picture / 2 + 10, y - 52, name, {
      ...words,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ffffff',
    });
    this.add.text(heading.x, heading.y + heading.height + 2, line, {
      ...words,
      fontSize: '14px',
      color: mission ? '#ffffff' : '#b9add6',
    });
  }

  private showTitles({ titles }: Progress): void {
    const unlocked = missions.flatMap((mission) =>
      (titles[mission.id] ?? []).flatMap((titleId) => mission.titles[titleId] ?? []),
    );
    addCentredText(this, 40, `TITLES ${unlocked.length}`, 34, '#ffd84d');
    if (unlocked.length === 0) {
      addCentredText(this, 230, 'None yet. Losing also earns Titles, so you have no excuse.', 26);
    }

    unlocked.slice(0, TITLE_ROWS * COLUMN_X.length).forEach((title, index) => {
      this.add
        .text(COLUMN_X[Math.floor(index / TITLE_ROWS)] ?? 0, 95 + (index % TITLE_ROWS) * 33, title, {
          fontFamily: 'monospace',
          fontSize: '18px',
          color: '#ffffff',
        })
        .setOrigin(0.5, 0);
    });
  }
}
