import { makeInkPicture } from '../../core/picture';
import { FURNITURE, WORLD, type Floor } from './map';
import { paintFloor, standingOn } from './paint-office';

/** From the floor up. The thumbstick is at 1000, over everything here. */
export const DEPTH = { floor: 0, marks: 2, people: 10, words: 300, glass: 800, cards: 900 } as const;
/** People lower down the picture are drawn in front. */
export const depthAt = (y: number): number => DEPTH.people + y / 10;

/** The office. Everything in it is painted once, and sorted by how far down the picture it stands. */
export class OfficeView {
  private readonly floors: Record<Floor, readonly Phaser.GameObjects.Image[]>;

  constructor(scene: Phaser.Scene) {
    this.floors = { 0: this.build(scene, 0), 1: this.build(scene, 1) };
  }

  private build(scene: Phaser.Scene, floor: Floor): Phaser.GameObjects.Image[] {
    const ground = `tnp-floor-${floor}`;
    makeInkPicture(scene, ground, WORLD.width, WORLD.height, (ink) => paintFloor(ink, floor));
    const standing = standingOn(floor, FURNITURE).map(({ name, x, y, order, bounds, paint }) => {
      makeInkPicture(scene, name, bounds.right - bounds.left, bounds.bottom - bounds.top, (ink) => {
        ink.translate(-bounds.left, -bounds.top);
        paint(ink);
      });
      return scene.add.image(x + bounds.left, y + bounds.top, name).setOrigin(0).setDepth(depthAt(order));
    });
    return [scene.add.image(0, 0, ground).setOrigin(0).setDepth(DEPTH.floor), ...standing];
  }

  showFloor(floor: Floor): void {
    for (const each of [0, 1] as const) for (const picture of this.floors[each]) picture.setVisible(each === floor);
  }
}

