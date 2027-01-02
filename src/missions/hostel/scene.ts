import Phaser from 'phaser';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { addMovement } from '../../core/movement';
import { addCentredText, addText } from '../../core/text';
import { box, drawRoom, makeArt, place, project, SHIRTS } from './art';
import { create as newGame, step, CREAKY, LEVELS, type State } from './logic';
import { makeSounds } from './sounds';

// Remembered while the page is open, so a win moves the player up a level next time
let nextLevel = 1;

export class HostelScene extends MissionScene {
  private game_!: State;
  private playing = false;
  private direction!: () => Phaser.Math.Vector2;
  private space?: Phaser.Input.Keyboard.Key;
  private finger: number | undefined;
  private tap: number | undefined;
  private phase = 'quiet';
  private bubbleIn = 0;
  private sfx!: ReturnType<typeof makeSounds>;
  private player!: Phaser.GameObjects.Sprite;
  private warden!: Phaser.GameObjects.Image;
  private kettle!: Phaser.GameObjects.Image;
  private live!: Map<object, { image: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }>;
  private marks!: Phaser.GameObjects.Graphics;
  private door!: Phaser.GameObjects.Graphics;
  private act!: Phaser.GameObjects.Arc;
  private actText!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private goal!: Phaser.GameObjects.Text;
  private noise!: Phaser.GameObjects.Text;
  private alert!: Phaser.GameObjects.Text;
  private picker!: { destroy(): void }[];

  create(): void {
    this.playing = false;
    this.finger = this.tap = undefined;
    this.phase = 'quiet';
    this.bubbleIn = 0;
    this.live = new Map();
    this.picker = [];
    this.sfx = makeSounds(this);
    makeArt(this);
    drawRoom(this.add.graphics());
    this.door = this.add.graphics();
    box(this.door, 0, 0, -2.9, 1.2, 1.9, 0.06, 0xe5d3ae);
    this.warden = this.add.image(0, 0, 'hostel-warden').setOrigin(0.5, 0.95).setDepth(1);
    this.player = this.add.sprite(0, 0, 'hostel-player').setOrigin(0.5, 0.95);
    this.setPlayer(this.player);
    this.kettle = this.add.image(0, 0, 'hostel-Kettle').setOrigin(0.5, 0.95);
    this.marks = this.add.graphics().setDepth(900);
    this.direction = addMovement(this);
    this.space = this.input.keyboard?.addKey('SPACE');

    this.act = this.add.circle(855, 450, 62, COLOURS.yellow, 0.9).setDepth(1000).setInteractive();
    this.actText = addText(this, 855, 450, '', { size: 18, colour: COLOURS.deep }).setOrigin(0.5).setDepth(1001);
    this.act.on('pointerdown', (p: Phaser.Input.Pointer) => (this.finger = p.id));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => { if (p.id === this.finger) this.finger = undefined; });
    const letGo = () => (this.finger = undefined);
    this.events.on('pause', letGo);
    this.events.once('shutdown', () => this.events.off('pause', letGo));

    this.status = addText(this, 20, 12, '', { size: 22 }).setDepth(1000);
    this.goal = addCentredText(this, 24, '', 20, COLOURS.yellow).setDepth(1000);
    this.noise = addText(this, 940, 12, '', { size: 22 }).setOrigin(1, 0).setDepth(1000);
    this.alert = addCentredText(this, 492, '', 26, COLOURS.yellow).setDepth(1000);

    if (this.isDemo) return this.begin(1);
    this.game_ = newGame(1, nextLevel);
    this.draw(false);
    this.picker.push(this.add.rectangle(480, 270, 960, 540, COLOURS.deep, 0.75).setDepth(1400));
    this.picker.push(addCentredText(this, 200, 'Choose a level (1 to 5)', 34, COLOURS.yellow).setDepth(1500));
    LEVELS.forEach((_, i) => {
      const level = i + 1;
      this.picker.push(new Button(this, {
        x: 280 + i * 100, y: 270, width: 80, height: 60, label: String(level),
        isMain: level === nextLevel, onPress: () => this.begin(level),
      }).setDepth(1500));
      this.input.keyboard?.addKey(['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'][i]!).on('down', () => this.begin(level));
    });
  }

  private begin(level: number): void {
    if (this.playing) return;
    this.playing = true;
    this.picker.forEach((part) => part.destroy());
    this.game_ = newGame(this.startStage, level);
    this.stageStarted(this.startStage);
    this.draw(false);
  }

  override update(_time: number, delta: number): void {
    if (!this.playing || this.game_.result) return;
    const s = this.game_;
    const dt = Math.min(delta, 50) / 1000;
    const hold = !!this.space?.isDown || this.finger !== undefined;
    const before = { stage: s.stage, items: s.items.length, fed: s.fed, ids: s.mates.map((m) => m.id), tile: s.tile, hidden: s.hidden, noise: s.noise };
    const { x, y } = this.direction();
    step(s, dt, { x, y, hold, ...(this.tap === undefined ? {} : { tap: this.tap }) });
    this.tap = undefined;

    if (s.stage !== before.stage) {
      this.sfx.level();
      // In Demo Mode the Mission ends after its one stage
      if (this.isDemo) s.result = { outcome: 'win', score: Math.round(Math.max(0, 1000 - 5 * s.peak)), titleId: 'win', reason: 'The water boiled and nobody heard a thing.' };
      else this.stageStarted(s.stage);
    }
    if (s.result) {
      if (s.result.outcome === 'win' && !this.isDemo) nextLevel = Math.min(LEVELS.length, s.level + 1);
      return this.finish(s.result);
    }

    if (s.items.length < before.items) this.sfx.pickup();
    if (s.fed > before.fed) this.sfx.yum();
    else if (before.ids.some((id) => !s.mates.some((m) => m.id === id))) this.sfx.shout();
    const [c, r] = s.tile.split(',').map(Number);
    if (s.tile !== before.tile && CREAKY.some(([a, b]) => a === c && b === r)) this.sfx.creak();
    if (before.noise < 75 && s.noise >= 75) this.sfx.warn();
    if (s.hidden && !before.hidden) this.sfx.hide();
    if (s.phase !== this.phase) {
      this.phase = s.phase;
      if (s.phase === 'warning') this.sfx.steps();
      if (s.phase === 'near') s.stage === 3 ? this.sfx.door() : this.sfx.steps();
    }
    this.bubbleIn -= dt;
    if (s.stage === 2 && hold && this.bubbleIn <= 0) {
      this.bubbleIn = 0.11;
      this.sfx.bubble();
      if (s.phase === 'near') this.sfx.whistle();
    }
    this.draw(hold);
  }

  private stand(image: Phaser.GameObjects.Image, x: number, y: number, size: number, lift = 0) {
    const at = place(x, y, lift);
    image.setPosition(at.x, at.y).setScale((size * at.scale) / 64).setDepth(y);
  }

  private draw(hold: boolean): void {
    const s = this.game_;
    const g = this.marks.clear();
    this.stand(this.player, s.player.x, s.player.y, 0.95);
    const open = s.stage === 3 && s.phase === 'near';
    this.stand(this.warden.setVisible(open), 480, 110, 1.2);
    this.door.setVisible(!open);
    const boiling = s.stage === 2;
    this.kettle.setVisible(s.stage > 1 && !s.hidden);
    this.stand(this.kettle, boiling ? 560 : s.player.x + 45, boiling ? 342 : s.player.y + 4, 0.75, boiling ? 0.1 : 0.3);
    if (boiling && hold) {
      const pot = place(560, 342, 0.7);
      for (let i = 0; i < 5; i++) {
        const t = (s.timeLeft * -0.9 + i / 5) % 1, rise = t < 0 ? t + 1 : t;
        g.fillStyle(0xffffff, 0.8 * (1 - rise)).fillCircle(pot.x + 12 * Math.sin(rise * 8), pot.y - 80 * rise, 6 + 10 * rise);
      }
    }

    const now = new Set<object>(s.stage === 1 ? s.items : s.mates);
    for (const [key, thing] of this.live) {
      if (now.has(key)) continue;
      thing.image.destroy();
      thing.label.destroy();
      this.live.delete(key);
    }
    for (const key of now) {
      const o = key as { x: number; y: number; name?: string; id?: number; patience?: number };
      let thing = this.live.get(key);
      if (!thing) {
        const image = this.add.image(0, 0, o.name ? `hostel-${o.name}` : `hostel-mate${o.id! % SHIRTS.length}`).setOrigin(0.5, 0.95);
        if (!o.name) image.setInteractive().on('pointerdown', () => (this.tap = o.id));
        const label = addText(this, 0, 0, '', { size: 16, colour: COLOURS.yellow }).setBackgroundColor('#0e2429').setOrigin(0.5).setDepth(950);
        thing = { image, label };
        this.live.set(key, thing);
      }
      this.stand(thing.image, o.x, o.y, o.name ? 0.75 : 0.95);
      const top = place(o.x, o.y, o.name ? 0.9 : 1.8);
      thing.label.setPosition(top.x, top.y).setText(o.name ?? `Bite! ${Math.ceil(o.patience!)}s`);
    }

    const you = place(s.player.x, s.player.y, 1.75);
    g.fillStyle(COLOURS.mint).fillTriangle(you.x - 9, you.y - 8, you.x + 9, you.y - 8, you.x, you.y + 5);
    const lamp = project(0, 0, 0).scale;
    g.fillStyle(0x000000, 0.5).fillRect(0, 0, 960, 44);
    const level = LEVELS[s.level - 1]!;
    this.status.setText(`Level ${s.level}  Stage ${s.stage}/3  ${Math.ceil(Math.max(0, s.timeLeft))}s`);
    this.goal.setText(s.stage === 1 ? `Find: ${s.items.map((i) => i.name).join(', ')}`
      : s.stage === 2 ? `Boil: ${Math.floor((100 * s.heat) / level.heat)}%` : `Bites: ${s.fed}/${level.mates}`);
    this.noise.setText(`Noise ${Math.round(s.noise)}`);
    const loud = s.noise >= 75;
    if (loud) g.lineStyle(Math.max(12, lamp / 8), COLOURS.coral).strokeRect(6, 6, 948, 528);
    this.alert.setText(loud ? 'You are being too loud!!'
      : s.stage === 1 || s.phase === 'quiet' ? ''
      : s.phase === 'warning' ? 'Footsteps coming...'
      : s.stage === 2 ? 'Right outside! Let go!' : 'WARDEN! Hide the kettle!');

    const usesButton = s.stage > 1;
    this.act.setVisible(usesButton).setAlpha(hold ? 1 : 0.75);
    this.actText.setVisible(usesButton).setText(s.stage === 2 ? 'HOLD\nTO BOIL' : 'HOLD\nTO HIDE');
  }
}
