import Phaser from 'phaser';
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';
import { FLOORS, ROOMS, WORLD, doorstep, type Box, type Point } from './building';

const SCALE = 0.18;
const PANEL = { x: 480, y: 318, width: 620, height: 424 } as const;
const LEFT = PANEL.x - (WORLD.width * SCALE) / 2;
const TOP = PANEL.y - PANEL.height / 2 + 28;

const onPlan = ({ x, y }: Point): Point => ({ x: LEFT + x * SCALE, y: TOP + y * SCALE });

/** The map on the wall, but in your pocket. It never says where the class is. Finding the number is the player's job. */
export class FloorPlan extends Phaser.GameObjects.Container {
  readonly #crowds: Phaser.GameObjects.Container;
  readonly #you: Phaser.GameObjects.Container;
  readonly #lecturer: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    super(scene);
    const art = new Phaser.GameObjects.Graphics(scene);
    art.fillStyle(COLOURS.deep, 0.97).fillRoundedRect(PANEL.x - PANEL.width / 2, PANEL.y - PANEL.height / 2, PANEL.width, PANEL.height, 18);
    art.fillStyle(COLOURS.panel);
    for (const floor of FLOORS) {
      const { x, y } = onPlan(floor);
      art.fillRect(x - (floor.width * SCALE) / 2, y - (floor.height * SCALE) / 2, floor.width * SCALE, floor.height * SCALE);
    }
    this.add([art, addText(scene, LEFT, TOP - 22, 'APJ MAP', { size: 24, colour: COLOURS.yellow, isHeading: true })]);
    this.add(addText(scene, LEFT, TOP + 338, 'Time keeps running! Press M or Map to close.', { size: 16, colour: COLOURS.mint }));

    for (const room of ROOMS) {
      const { x, y } = onPlan(doorstep(room));
      const middle = y + (room.wall === 'top' ? -13 : 13);
      art.fillStyle(COLOURS.sign).fillRoundedRect(x - 20, middle - 12, 40, 24, 5);
      this.add(addText(scene, x, middle, String(room.id), { size: 18 }).setOrigin(0.5));
    }
    this.#crowds = new Phaser.GameObjects.Container(scene);
    this.#you = this.#addMarker('YOU', COLOURS.yellow);
    this.#lecturer = this.#addMarker('LECTURER', COLOURS.coral);
    this.add([this.#crowds, this.#lecturer, this.#you]);
    scene.add.existing(this);
  }

  showCrowds(crowds: readonly Box[]): void {
    this.#crowds.removeAll(true);
    for (const crowd of crowds) {
      const { x, y } = onPlan(crowd);
      const [width, height] = [Math.max(36, crowd.width * SCALE), Math.max(30, crowd.height * SCALE)];
      this.#crowds.add(this.scene.add.rectangle(x, y, width, height, COLOURS.coral));
      this.#crowds.add(addText(this.scene, x, y, 'X', { size: 22, colour: COLOURS.deep, isHeading: true }).setOrigin(0.5));
    }
  }

  showPeople(player: Point, lecturer: Point | undefined): void {
    const you = onPlan(player);
    this.#you.setPosition(you.x, you.y);
    this.#lecturer.setVisible(lecturer !== undefined);
    if (!lecturer) return;
    const { x, y } = onPlan(lecturer);
    this.#lecturer.setPosition(x, y);
  }

  #addMarker(name: string, colour: number): Phaser.GameObjects.Container {
    const { scene } = this;
    const dot = scene.add.circle(0, 0, 7, colour).setStrokeStyle(3, COLOURS.deep);
    const words = addText(scene, 0, 8, name, { size: 13, colour }).setOrigin(0.5, 0);
    return new Phaser.GameObjects.Container(scene, 0, 0, [dot, words]);
  }
}
