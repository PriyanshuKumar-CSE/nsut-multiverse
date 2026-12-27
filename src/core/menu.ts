import Phaser from 'phaser';

export interface MenuItem {
  label: string;
  x: number;
  y: number;
  onChoose: () => void;
}

const BUTTON = { width: 400, height: 56 } as const;
/** A menu waits for a pause this long, so mashing a button in a Mission can't choose something. */
const QUIET_MS = 400;

/** Buttons that work by touch, mouse, or arrow keys with Enter or Space. */
export function addMenu(scene: Phaser.Scene, items: MenuItem[]): void {
  let selected = 0;
  let state: 'waiting' | 'ready' | 'chosen' = 'waiting';
  const quiet = scene.time.addEvent({
    delay: QUIET_MS,
    callback: () => {
      state = 'ready';
    },
  });
  const keepWaiting = () => {
    if (state === 'waiting') quiet.elapsed = 0;
  };
  scene.input.on('pointerdown', keepWaiting);
  // Holding a key isn't mashing, so its repeats don't count.
  scene.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
    if (!event.repeat) keepWaiting();
  });

  const choose = (index: number) => {
    if (state !== 'ready') return;
    state = 'chosen';
    items[index]?.onChoose();
  };

  const buttons = items.map(({ label, x, y }, index) => {
    const box = scene.add
      .rectangle(x, y, BUTTON.width, BUTTON.height, 0x3b1f7a)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => select(index))
      .on('pointerdown', () => choose(index));
    const text = scene.add
      .text(x, y, '', { fontFamily: 'monospace', fontSize: '22px', color: '#ffffff' })
      .setOrigin(0.5);
    return { box, text, label };
  });

  function select(index: number): void {
    selected = Phaser.Math.Wrap(index, 0, buttons.length);
    buttons.forEach(({ box, text, label }, i) => {
      box.setStrokeStyle(i === selected ? 4 : 0, 0xffd84d);
      text.setText(i === selected ? `> ${label} <` : label);
    });
  }
  select(0);

  const onKey = (key: string, action: () => void) =>
    scene.input.keyboard?.addKey(key).on('down', action);
  onKey('UP', () => select(selected - 1));
  onKey('LEFT', () => select(selected - 1));
  onKey('DOWN', () => select(selected + 1));
  onKey('RIGHT', () => select(selected + 1));

  // Choosing on release means the key is never still held when the next scene starts.
  for (const name of ['ENTER', 'SPACE']) {
    let pressedHere = false;
    onKey(name, () => {
      pressedHere = state === 'ready';
    })?.on('up', () => {
      if (pressedHere) choose(selected);
    });
  }
}
