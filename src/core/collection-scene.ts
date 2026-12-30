import Phaser from 'phaser';
import { showCampusBehind } from './campus-behind';
import { DIMENSIONS, type Dimension } from './dimensions';
import { FINAL_PORTAL } from './hub-map';
import { COLOURS } from './look';
import { addMenu } from './menu';
import type { MissionInfo } from './mission';
import { missions } from './missions';
import { playerProgress } from './player-progress';
import type { Progress } from './progress';
import { MAIN_BUTTON, OTHER_BUTTON, SCREEN } from './screen';
import { showing } from './showing';
import { Pill, addCentredText, addText } from './text';

type Page = 'cards' | 'titles';

interface CollectionData {
  /** Where the player was standing in the Hub. */
  at: { x: number; y: number };
  page?: Page;
}

const LEFT = 30;
const COLUMN = 304;
const COLUMNS = 3;
const CARD = { width: 292, height: 114, picture: 94, top: 76, row: 124 } as const;
const TITLES = { rows: 10, top: 80, row: 36 } as const;
const BUTTON_Y = 484;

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
    showCampusBehind(this, { at: FINAL_PORTAL, on: { x: SCREEN.width / 2, y: 235 }, zoom: 1, shade: 'all' });
    if (page === 'cards') this.showCards(progress);
    else this.showTitles(progress);

    const other: Page = page === 'cards' ? 'titles' : 'cards';
    const row = (button: typeof MAIN_BUTTON) => ({ ...button, x: button.x - MAIN_BUTTON.x + LEFT + MAIN_BUTTON.width / 2, y: BUTTON_Y, height: 50 });
    addMenu(this, [
      { ...row(MAIN_BUTTON), label: 'Back to campus', onChoose: () => this.scene.start('hub', { at }) },
      {
        ...row(OTHER_BUTTON),
        label: other === 'titles' ? 'See Titles' : 'See Cards',
        onChoose: () => this.scene.start('collection', { at, page: other }),
      },
    ]);
    showing(this, { scene: `collection:${page}` });
  }

  private showHeading(heading: string, count: string): void {
    addText(this, LEFT, 10, heading, { size: 40, colour: COLOURS.yellow, isHeading: true }).setAngle(-1.5);
    addText(this, SCREEN.width - LEFT, 30, count, { size: 18, colour: COLOURS.mint }).setOrigin(1, 0);
  }

  private showCards({ won }: Progress): void {
    const unlocked = missions.filter(({ id }) => won.includes(id));
    const count = DIMENSIONS.filter(({ id }) => unlocked.some((mission) => mission.id === id)).length;
    this.showHeading('CHARACTER CARDS', `${count} of ${DIMENSIONS.length} unlocked`);

    DIMENSIONS.forEach((dimension, index) => {
      const x = LEFT + (index % COLUMNS) * COLUMN;
      const y = CARD.top + Math.floor(index / COLUMNS) * CARD.row;
      this.showCard(x, y, dimension, unlocked.find(({ id }) => id === dimension.id));
    });
  }

  /** Without a Mission, the Card is still locked. x and y are its top left corner. */
  private showCard(x: number, y: number, dimension: Dimension, mission?: MissionInfo): void {
    const edge = (CARD.height - CARD.picture) / 2;
    const middle = { x: x + edge + CARD.picture / 2, y: y + CARD.height / 2 };
    this.add
      .graphics()
      .fillStyle(mission ? COLOURS.panel : COLOURS.quiet)
      .fillRoundedRect(x, y, CARD.width, CARD.height, 14)
      .fillStyle(mission ? dimension.colour : COLOURS.deep)
      .fillRoundedRect(x + edge, y + edge, CARD.picture, CARD.picture, 10);
    if (mission) {
      this.add.image(middle.x, middle.y, pictureKey(mission)).setDisplaySize(CARD.picture - 8, CARD.picture - 8);
    } else {
      addText(this, middle.x, middle.y, '?', { size: 48, colour: COLOURS.panel, isHeading: true }).setOrigin(0.5);
    }

    const wordsX = x + edge + CARD.picture + 8;
    const wrap = x + CARD.width - wordsX - 8;
    const name = mission ? mission.card.name : dimension.sign;
    const line = mission ? mission.card.line : 'Win its Mission to unlock';
    const heading = addText(this, wordsX, y + 8, name, { size: 20, wrap, colour: mission ? COLOURS.cream : COLOURS.faded });
    addText(this, wordsX, heading.y + heading.height - 4, line, { size: 14, wrap, colour: mission ? COLOURS.mint : COLOURS.faded });
  }

  private showTitles({ titles }: Progress): void {
    const unlocked = missions.flatMap((mission) =>
      (titles[mission.id] ?? []).flatMap((titleId) => mission.titles[titleId] ?? []),
    );
    this.showHeading('TITLES', `${unlocked.length} unlocked`);
    if (unlocked.length === 0) {
      addCentredText(this, 230, 'None yet. Losing also earns Titles, so you have no excuse.', 26);
    }

    unlocked.slice(0, TITLES.rows * COLUMNS).forEach((title, index) => {
      const x = LEFT + Math.floor(index / TITLES.rows) * COLUMN;
      new Pill(this, x, TITLES.top + (index % TITLES.rows) * TITLES.row, title, { height: 32, fit: CARD.width - 24 });
    });
  }
}
