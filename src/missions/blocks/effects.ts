import { COLOURS } from '../../core/look';
import { SCREEN } from '../../core/screen';
import { SLANT, addText } from '../../core/text';
import { DEPTH, SCALE, depthAt } from './building-view';
import { addBanner } from './hud';
import type { Floor, Point } from './map';
import { DARKNESS, officerPicture } from './pictures';

const IRIS_MS = 650;
const AMBUSH_MS = 1150;
/** Lightning on the top floor: how long between strikes, and how bright each moment of one is. Two soft flashes, never more. */
const STRIKE_EVERY = { least: 7500, most: 13_500 } as const;
const STRIKE: readonly (readonly [ms: number, light: number])[] = [[0, 0], [60, 0.36], [150, 0.06], [330, 0.06], [390, 0.26], [900, 0]];
const THUNDER_AFTER = 420;

/** Everything that is only for show: weather, dust, shakes and big words. */
export class Effects {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly darkness: Phaser.GameObjects.Image;
  private readonly sunset: Phaser.GameObjects.Graphics;
  private readonly iris: Phaser.GameObjects.Graphics;
  private readonly dust: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly behind: Phaser.GameObjects.Text;
  private readonly caught: Phaser.GameObjects.Container;
  private readonly caughtBanner: Phaser.GameObjects.Container;
  private readonly officer: Phaser.GameObjects.Image;
  private readonly caughtLine: Phaser.GameObjects.Text;
  private readonly lostHeart: Phaser.GameObjects.Text;
  private readonly fog: Phaser.GameObjects.TileSprite;
  private readonly lightning: Phaser.GameObjects.Rectangle;
  private readonly confetti: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly face: Phaser.GameObjects.Image;
  private danger = 0;
  private isHaunted = false;
  private strikeAt = 0;
  private hasThundered = true;

  constructor(private readonly scene: Phaser.Scene, private readonly onThunder: () => void) {
    const { width, height } = SCREEN;
    this.darkness = scene.add.image(0, 0, 'blocks-darkness').setDisplaySize(DARKNESS.width, DARKNESS.height).setDepth(DEPTH.weather);
    this.sunset = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.weather);
    this.sunset.fillGradientStyle(0xb0457a, 0xff8f3a, 0x7a3a7a, 0xff7040, 0.26, 0.2, 0.28, 0.24).fillRect(0, 0, width, height);
    this.fog = scene.add.tileSprite(0, 0, width, height, 'blocks-fog').setOrigin(0).setScrollFactor(0).setDepth(DEPTH.weather + 4).setAlpha(0.34).setTint(0x9fd6c9);
    this.lightning = scene.add.rectangle(0, 0, width, height, 0xd5e6ff).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.weather + 5).setAlpha(0);
    this.confetti = scene.add
      .particles(0, 0, 'blocks-puff', {
        x: { min: 0, max: width + 200 }, y: -12, speedY: { min: 34, max: 78 }, speedX: { min: -46, max: -8 }, rotate: { min: 0, max: 360 },
        scaleX: { min: 0.14, max: 0.34 }, scaleY: { min: 0.1, max: 0.2 }, lifespan: 9000, frequency: 210, tint: [COLOURS.yellow, COLOURS.coral, COLOURS.mint, 0xff8ad1, 0xffffff],
      })
      .setScrollFactor(0).setDepth(DEPTH.weather + 5);
    this.face = scene.add.image(width / 2, height / 2, 'blocks-ghost').setOrigin(0.5, 0.42).setScrollFactor(0).setDepth(905).setVisible(false);
    this.glow = scene.add.image(0, 0, 'blocks-glow').setOrigin(0).setScrollFactor(0).setDepth(DEPTH.words - 5).setAlpha(0);
    this.iris = scene.add.graphics().setScrollFactor(0).setDepth(990);
    this.dust = scene.add
      .particles(0, 0, 'blocks-puff', { speed: { min: 8, max: 34 }, angle: { min: 200, max: 340 }, scale: { start: 0.42, end: 0 }, alpha: { start: 0.7, end: 0 }, lifespan: 380, emitting: false })
      .setDepth(DEPTH.people);
    this.sparks = scene.add
      .particles(0, 0, 'blocks-spark', { speed: { min: 60, max: 210 }, scale: { start: 1, end: 0 }, rotate: { min: 0, max: 180 }, lifespan: 650, gravityY: 180, emitting: false })
      .setDepth(DEPTH.words);
    this.behind = addText(scene, width / 2, 404, 'PEECHE DEKH!!', { size: 84, colour: COLOURS.coral, isHeading: true })
      .setOrigin(0.5).setAngle(SLANT).setStroke('#0b1f24', 18).setScrollFactor(0).setDepth(880).setVisible(false);

    this.officer = scene.add.image(width / 2, 0, officerPicture(scene, 'standing', 4)).setOrigin(0.5, 1);
    this.caughtLine = addText(scene, width / 2, 432, '', { size: 25, align: 'center' }).setOrigin(0.5);
    this.lostHeart = addText(scene, width / 2, 474, '', { size: 32, colour: COLOURS.yellow, isHeading: true }).setOrigin(0.5);
    const cover = scene.add.rectangle(0, 0, width, height, COLOURS.deep, 0.78).setOrigin(0);
    const board = scene.add.graphics().fillStyle(COLOURS.panelEdge).fillRoundedRect(170, 398, 620, 112, 18).fillStyle(COLOURS.panel).fillRoundedRect(170, 398, 620, 105, 18);
    this.caught = scene.add.container(0, 0, [cover, this.officer, board, this.caughtLine, this.lostHeart]).setScrollFactor(0, 0, true).setDepth(910).setVisible(false);
    this.caughtBanner = addBanner(scene, 'PROXY DETECTED!', 92).setVisible(false);
  }

  /** It gets later on every floor. */
  showFloor(floor: Floor, ms: number): void {
    this.isHaunted = floor === 2;
    this.sunset.setVisible(floor === 1);
    this.confetti.setVisible(floor === 1);
    if (floor === 1) this.confetti.start();
    else this.confetti.stop();
    this.darkness.setVisible(this.isHaunted);
    this.fog.setVisible(this.isHaunted);
    this.lightning.setAlpha(0);
    this.strikeAt = ms + 4600;
    this.hasThundered = false;
    this.endAmbush();
  }

  /** `iris` is how long ago the floor began. `isChased` turns the edges red. */
  draw(player: Point, irisMs: number, isChased: boolean, ms: number, seconds: number): void {
    this.darkness.setPosition(player.x * SCALE, player.y * SCALE - 24);
    this.danger += ((isChased ? 1 : 0) - this.danger) * Math.min(1, seconds * 7);
    this.glow.setAlpha(this.danger * (0.75 + 0.25 * Math.sin(ms / 95)));
    this.drawIris(player, irisMs / IRIS_MS);
    if (this.isHaunted) this.drawStorm(ms);
  }

  private drawStorm(ms: number): void {
    const { scrollX, scrollY } = this.scene.cameras.main;
    this.fog.setTilePosition(scrollX * 1.12 + ms * 0.016, scrollY * 1.12 + Math.sin(ms / 2600) * 20);
    const since = ms - this.strikeAt;
    const light = brightnessAt(since);
    this.lightning.setAlpha(light);
    // The old tube lights are trying their best.
    const flicker = Math.sin(ms / 47) * Math.sin(ms / 613) > 0.86 ? 0.12 : 0;
    this.darkness.setAlpha(1 - light * 1.6 - flicker);
    if (!this.hasThundered && since > THUNDER_AFTER) {
      this.hasThundered = true;
      this.onThunder();
    }
    if (since > 1000) {
      this.strikeAt = ms + STRIKE_EVERY.least + Math.random() * (STRIKE_EVERY.most - STRIKE_EVERY.least);
      this.hasThundered = false;
    }
  }

  /** Right in your face. */
  boo(): void {
    this.scene.cameras.main.shake(420, 0.017);
    this.scene.tweens.killTweensOf(this.face);
    this.face.setVisible(true);
    this.scene.tweens.add({
      targets: this.face, scale: { from: 0.4, to: 3.1 }, alpha: { from: 1, to: 0 }, angle: { from: -8, to: 6 }, duration: 620, ease: 'Quad.easeOut',
      onComplete: () => this.face.setVisible(false),
    });
  }

  /** Opens like an eye from the player. */
  private drawIris(player: Point, part: number): void {
    this.iris.clear();
    if (part >= 1) return;
    const { scrollX, scrollY } = this.scene.cameras.main;
    const radius = 720 * part ** 2.2;
    this.iris.lineStyle(1400, COLOURS.deep, 1).strokeCircle(player.x * SCALE - scrollX, player.y * SCALE - scrollY - 24, radius + 700);
  }

  puff({ x, y }: Point, count = 1): void {
    this.dust.setDepth(depthAt(y) - 0.1).explode(count, x * SCALE, y * SCALE);
  }

  sparkle({ x, y }: Point): void {
    this.sparks.explode(22, x * SCALE, y * SCALE - 30);
  }

  /** Words that float up and fade. */
  float({ x, y }: Point, words: string, colour: number, up = 84): void {
    const text = addText(this.scene, x * SCALE, y * SCALE - up, words, { size: 28, colour, isHeading: true }).setOrigin(0.5).setAngle(SLANT).setStroke('#0b1f24', 8).setDepth(DEPTH.words + 5);
    this.scene.tweens.add({ targets: text, y: text.y - 46, alpha: { from: 1, to: 0 }, duration: 950, ease: 'Sine.easeOut', onComplete: () => text.destroy() });
  }

  /** Achanak, peeche se. */
  ambush(): void {
    this.scene.cameras.main.shake(280, 0.011).flash(160, 255, 120, 90, true);
    this.scene.tweens.killTweensOf(this.behind);
    this.behind.setVisible(true).setAlpha(1);
    this.scene.tweens.add({ targets: this.behind, scale: { from: 2.1, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: this.behind, alpha: 0, delay: AMBUSH_MS, duration: 200, onComplete: () => this.behind.setVisible(false) });
  }

  /** The player has seen them, and hidden. */
  endAmbush(): void {
    this.scene.tweens.killTweensOf(this.behind);
    this.behind.setVisible(false);
  }

  showCaught(line: string, heartsLeft: number): void {
    this.scene.cameras.main.shake(260, 0.014);
    this.caughtLine.setText(line);
    this.lostHeart.setText(heartsLeft === 0 ? 'NO HEARTS LEFT' : `${'♥'.repeat(heartsLeft)} LEFT. RUN!`);
    this.caught.setVisible(true);
    this.caughtBanner.setVisible(true);
    const { tweens } = this.scene;
    tweens.add({ targets: this.officer, y: { from: 720, to: 416 }, duration: 380, ease: 'Back.easeOut' });
    tweens.add({ targets: this.caughtBanner, x: { from: -SCREEN.width / 2, to: SCREEN.width / 2 }, duration: 240, ease: 'Back.easeOut' });
  }

  hideCaught(): void {
    this.caught.setVisible(false);
    this.caughtBanner.setVisible(false);
  }
}

/** How bright the sky is, this long after a strike began. */
function brightnessAt(ms: number): number {
  for (let index = 1; index < STRIKE.length; index++) {
    const [from, low] = STRIKE[index - 1]!;
    const [to, high] = STRIKE[index]!;
    if (ms >= from && ms < to) return low + ((high - low) * (ms - from)) / (to - from);
  }
  return 0;
}
