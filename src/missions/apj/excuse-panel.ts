import Phaser from 'phaser';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import { SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { EXCUSE_TIME, type Heist } from './logic';

const PANEL = { left: 170, top: 50, width: 620, height: 440 } as const;
const INSIDE = { left: PANEL.left + 34, width: PANEL.width - 68 } as const;

/** A lecturer wants an answer: 1, 2 or 3, before the yellow bar runs out. */
export class ExcusePanel extends Phaser.GameObjects.Container {
  readonly #who: Phaser.GameObjects.Text;
  readonly #question: Phaser.GameObjects.Text;
  readonly #bar: Phaser.GameObjects.Rectangle;
  readonly #choices: Button[];

  constructor(scene: Phaser.Scene, onAnswer: (choice: number) => void) {
    super(scene);
    const shade = scene.add.rectangle(0, 0, SCREEN.width, SCREEN.height, 0x08191c, 0.7).setOrigin(0).setInteractive();
    const back = scene.add
      .graphics()
      .fillStyle(0x102728)
      .fillRoundedRect(PANEL.left, PANEL.top, PANEL.width, PANEL.height, 20)
      .lineStyle(1, 0x99eed1, 0.3)
      .strokeRoundedRect(PANEL.left, PANEL.top, PANEL.width, PANEL.height, 20);
    this.#who = addText(scene, INSIDE.left, 72, '', { size: 15, colour: COLOURS.mint, spacing: 2 });
    this.#question = addText(scene, INSIDE.left, 158, '', { size: 21, wrap: INSIDE.width });
    this.#bar = scene.add.rectangle(INSIDE.left + 4, 268, INSIDE.width - 8, 8, COLOURS.yellow).setOrigin(0, 0.5);
    this.#choices = [0, 1, 2].map(
      (choice) =>
        new Button(scene, {
          x: SCREEN.width / 2,
          y: 312 + choice * 62,
          width: INSIDE.width,
          height: 50,
          label: '',
          textSize: 19,
          onPress: () => onAnswer(choice),
        }),
    );
    this.add([
      shade,
      back,
      this.#who,
      addText(scene, INSIDE.left, 96, '“You in yellow!”', { size: 42, colour: COLOURS.yellow, isHeading: true }),
      this.#question,
      addText(scene, INSIDE.left, 226, 'Pick a believable excuse. It works once in each room.', { size: 15, colour: COLOURS.faded }),
      this.#bar,
      ...this.#choices,
    ]);
    scene.add.existing(this);
    this.setVisible(false);
  }

  show({ excuse, place, doubt }: Heist): void {
    this.setVisible(excuse !== undefined);
    if (!excuse) return;
    this.#bar.setScale(excuse.timeLeft / EXCUSE_TIME, 1);
    this.#who.setText(`APJ ${place} / ${excuse.askedBy.toUpperCase()} / ${Math.floor(doubt)}% DOUBT`);
    this.#question.setText(excuse.question);
    this.#choices.forEach((button, index) => button.setLabel(`${index + 1}   ${excuse.choices[index]}`));
  }
}
