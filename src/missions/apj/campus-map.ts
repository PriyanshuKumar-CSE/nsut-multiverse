import Phaser from 'phaser';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';
import { BUS_STOP, DOORS, PATHS, STAIRCASES, doorOf } from './building';
import { chitsNeeded, isShut, type Heist } from './logic';
import { makePanel } from './panel';

const PANEL = { left: 100, top: 20, width: 760, height: 500 } as const;
const SCALE = 7.2;
const LEFT = 330;
const TOP = 112;
const onMap = (x: number, z: number) => ({ x: LEFT + x * SCALE, y: TOP + z * SCALE });

/** The map on M. The clock stops while it is open. */
export class CampusMap extends Phaser.GameObjects.Container {
  readonly #marks: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, onClose: () => void) {
    super(scene);
    const art = scene.add.graphics();
    art.fillStyle(0x375153);
    for (const { left, right, back, front } of PATHS) {
      const { x, y } = onMap(left, back);
      art.fillRect(x, y, (right - left) * SCALE, (front - back) * SCALE);
    }
    this.#marks = scene.add.container();
    this.add([...makePanel(scene, PANEL.left, PANEL.top, PANEL.width, PANEL.height), art, addText(scene, 128, 32, 'APJ / WAYFINDING', { size: 15, colour: COLOURS.mint, spacing: 2 })]);
    for (const { rooms, z, width } of STAIRCASES) {
      const { x, y } = onMap(0, z);
      art.fillStyle(0x97b7ab, 0.35);
      for (let step = -6; step <= 6; step++) art.fillRect(x + step * SCALE - 1, y - (width / 2) * SCALE + 1, 2, width * SCALE - 2);
      this.add(addText(scene, x, y, rooms.join(' ↔ '), { size: 14 }).setOrigin(0.5));
    }
    const key = [
      ['■  Chit', COLOURS.yellow],
      ['✓  In the bag', COLOURS.mint],
      ['■  Chai, +8 s', 0xbac2ba],
      ['●  You', COLOURS.coral],
    ] as const;
    key.forEach(([words, colour], index) => this.add(addText(scene, 690, 120 + index * 28, words, { size: 16, colour })));
    this.add([
      this.#marks,
      addText(scene, 128, 462, 'Walk down the side passages between rows. The clock is stopped.', { size: 16 }),
      new Button(scene, { x: 768, y: 474, width: 140, height: 48, label: 'Back [M]', isMain: true, textSize: 19, onPress: onClose }),
    ]);
    scene.add.existing(this);
  }

  show(heist: Heist): void {
    this.setVisible(true);
    this.#marks.removeAll(true);
    const { scene } = this;
    for (const { room, x: doorX, z, isFront } of DOORS) {
      const spot = onMap(doorX, z);
      const y = spot.y + (isFront ? -9 : 9);
      const isTaken = heist.chits.includes(room);
      const isChit = chitsNeeded(heist).includes(room);
      const isClosed = isShut(heist, room);
      const colour = isTaken ? COLOURS.mint : isChit ? COLOURS.yellow : isClosed ? COLOURS.faded : 0xbac2ba;
      const words = `${isTaken ? '✓ ' : 'APJ '}${room}${isClosed ? (isChit ? ' later' : ' shut') : ''}`;
      this.#marks.add(scene.add.rectangle(spot.x, y, words.length > 7 ? 88 : 62, 22, colour));
      this.#marks.add(addText(scene, spot.x, y, words, { size: 14, colour: COLOURS.deep }).setOrigin(0.5));
    }
    const bus = onMap(BUS_STOP.x, BUS_STOP.z);
    this.#marks.add(addText(scene, bus.x, bus.y, 'BUS', { size: 15, colour: COLOURS.mint }).setOrigin(0.5));
    const you = heist.place === undefined ? heist : doorOf(heist.place);
    const { x, y } = onMap(you.x, you.z);
    this.#marks.add(scene.add.circle(x, y, 8, 0xff613e).setStrokeStyle(3, 0xffffff));
  }
}
