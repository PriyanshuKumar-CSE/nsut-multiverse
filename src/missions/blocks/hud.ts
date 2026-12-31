import Phaser from 'phaser';
import { Button } from '../../core/button';
import { COLOURS } from '../../core/look';
import type { Stage } from '../../core/mission';
import { HUB_BAR, SCREEN } from '../../core/screen';
import { Tag } from '../../core/tag';
import { SLANT, addText } from '../../core/text';
import { DEPTH, SCALE } from './building-view';
import { interiorOf } from './interior';
import { FULL_HEARTS, INTRO_MS, PATIENCE_MS, STAGES, currentGoal, gateMsLeft, hasKey, patienceOf, roomNearby, type Escape } from './logic';
import { distance, inFrontOf, roomNamed, type Point } from './map';
import { MINIMAP, makeMinimap } from './pictures';

const GLASS = 800;
const CARDS = 900;
const MAP_AT = { x: SCREEN.width - MINIMAP.width - 20, y: 8 } as const;
const HURRY_SECONDS = 15;
const BUTTON = { x: 836, y: 486, width: 220, height: 72 } as const;
const DUCK_BUTTON = { x: 636, y: 486, width: 160, height: 72 } as const;
const DARK_CORAL = 0xb23c22;

export const FLOORS: Record<Stage, { readonly name: string; readonly time: string; readonly mood: string; readonly goal: string; readonly story: string }> = {
  1: {
    name: 'GROUND FLOOR',
    time: '4:00 PM',
    mood: 'CLASS TIME',
    goal: 'Reach the stairs in Block 5',
    story: 'Follow the yellow arrows to the stairs. Stay out of the torchlight, or hide in a class!',
  },
  2: {
    name: 'FIRST FLOOR',
    time: '6:30 PM',
    mood: 'FEST NIGHT',
    goal: 'Reach the stairs in Block 4',
    story: 'Duck [C] under the fest banners, or everyone will hear you. In a chase, let the guards run into them!',
  },
  3: {
    name: 'SECOND FLOOR',
    time: '9:00 PM',
    mood: 'HAUNTED',
    goal: 'Run to the roof stairs in Block 8A',
    story: 'Some seniors never got to 75%. Duck [C] and they float over you. Take the roof key from the lab in Block 5.',
  },
};
const FIND_KEY = 'Take the roof key from the lab in Block 5';

/** Everything on the glass: the bar at the top, the button, and the tags that follow things in the building. */
export class Hud {
  private readonly hearts: Tag;
  private readonly floor: Tag;
  private readonly bell: Tag;
  private readonly objective: Tag;
  private readonly dots: Phaser.GameObjects.Graphics;
  private readonly button: Button;
  private readonly duckButton: Button;
  private readonly doorTag: Tag;
  private readonly goalTag: Tag;
  private readonly teacher: Tag;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly news: Tag;
  private readonly card: Phaser.GameObjects.Container;
  private readonly cardWords: Record<'kicker' | 'title' | 'story', Phaser.GameObjects.Text>;

  constructor(private readonly scene: Phaser.Scene, onHide: () => void, onDuck: () => void) {
    const { middle: y, height } = HUB_BAR;
    this.hearts = this.onGlass(new Tag(scene, 0, y, { size: 24, height, colour: COLOURS.coral }));
    this.floor = this.onGlass(new Tag(scene, 0, y, { size: 18, height }));
    this.bell = this.onGlass(new Tag(scene, SCREEN.width / 2 + 6, y, { size: 24, height }));
    this.objective = this.onGlass(new Tag(scene, 0, 82, { size: 16, height: 32, colour: COLOURS.mint }));
    this.addMinimap();
    this.dots = this.onGlass(scene.add.graphics(), GLASS + 1);
    this.button = this.onGlass(new Button(scene, { ...BUTTON, label: '', isMain: true, textSize: 26, onPress: onHide }));
    this.duckButton = this.onGlass(new Button(scene, { ...DUCK_BUTTON, label: 'Duck [C]', textSize: 24, onPress: onDuck }));

    const tag = { size: 15, colour: COLOURS.deep } as const;
    this.doorTag = new Tag(scene, 0, 0, { ...tag, fill: COLOURS.yellow }).setDepth(DEPTH.words + 1);
    this.teacher = new Tag(scene, 0, 0, { ...tag, fill: COLOURS.cream }).setDepth(DEPTH.words + 1);
    this.goalTag = this.onGlass(new Tag(scene, 0, 0, { ...tag, size: 16, fill: COLOURS.yellow, height: 28 }), DEPTH.words + 2);
    this.bar = scene.add.graphics().setDepth(DEPTH.words + 1);
    this.news = this.onGlass(new Tag(scene, 330, 136, { size: 20, wrap: 560, height: 44, colour: COLOURS.deep, fill: COLOURS.yellow }), CARDS);

    this.cardWords = {
      kicker: addText(scene, -290, -72, '', { size: 15, colour: COLOURS.mint, spacing: 3 }),
      title: addText(scene, -292, -52, '', { size: 46, colour: COLOURS.yellow, isHeading: true }),
      story: addText(scene, -290, 8, '', { size: 19, wrap: 580 }),
    };
    const back = scene.add.graphics().fillStyle(COLOURS.panelEdge).fillRoundedRect(-316, -88, 632, 184, 18).fillStyle(COLOURS.panel).fillRoundedRect(-316, -88, 632, 176, 18);
    this.card = this.onGlass(scene.add.container(SCREEN.width / 2, 420, [back, ...Object.values(this.cardWords)]), CARDS);
  }

  private onGlass<Thing extends Phaser.GameObjects.Container | Phaser.GameObjects.Image | Phaser.GameObjects.Graphics>(thing: Thing, depth: number = GLASS): Thing {
    if (thing instanceof Phaser.GameObjects.Container) thing.setScrollFactor(0, 0, true);
    else thing.setScrollFactor(0);
    return thing.setDepth(depth) as Thing;
  }

  private addMinimap(): void {
    const { x, y } = MAP_AT;
    this.onGlass(this.scene.add.graphics().fillStyle(COLOURS.deep, 0.95).fillRoundedRect(x - 8, y, MINIMAP.width + 16, MINIMAP.height + 14, 12));
    this.onGlass(this.scene.add.image(x, y + 7, makeMinimap(this.scene)).setOrigin(0).setDisplaySize(MINIMAP.width, MINIMAP.height));
  }

  /** Call as each floor begins. */
  showFloor(stage: Stage, isDemo: boolean): void {
    const { name, time, mood, story } = FLOORS[stage];
    this.cardWords.kicker.setText(`${isDemo ? '' : `STAGE ${stage} OF 3  •  `}${time}  •  ${mood}`);
    this.cardWords.title.setText(name);
    this.cardWords.story.setText(story);
  }

  /** `ms` only counts while the Mission is running. `newsMs` is how long ago the news came. */
  draw(escape: Escape, ms: number, newsMs: number): void {
    this.drawTop(escape, ms);
    this.drawMinimap(escape, ms);
    this.drawButton(escape);
    this.drawTags(escape, ms);
    this.drawGoal(escape, ms);

    const { phase, phaseMs, news } = escape;
    const isGood = news?.line.includes('KEY');
    this.news.say(phase === 'sneaking' && news && newsMs < 3200 ? news.line : undefined, isGood ? COLOURS.yellow : COLOURS.coral);
    this.news.setScale(Math.min(1, 0.7 + newsMs / 400));
    const arriving = Math.min(1, phaseMs / 260);
    const leaving = Math.max(0, (phaseMs - INTRO_MS + 260) / 260);
    this.card.setVisible(phase === 'intro').setY(420 + (1 - arriving) ** 2 * 190 + leaving ** 2 * 240);
  }

  private drawTop({ stage, msLeft, hearts }: Escape, ms: number): void {
    placeLeft(this.hearts.say(`${'♥'.repeat(hearts)}${'♡'.repeat(FULL_HEARTS - hearts)}`), 12);
    placeLeft(this.floor.say(`${FLOORS[stage].name}  •  ${FLOORS[stage].time}`), this.hearts.x + this.hearts.width / 2 + 8);
    const seconds = Math.ceil(msLeft / 1000);
    const isLate = seconds <= HURRY_SECONDS;
    placeLeft(this.bell.say(`BELL ${seconds}${isLate ? '!' : ''}`, isLate ? DARK_CORAL : COLOURS.deep), this.floor.x + this.floor.width / 2 + 8);
    this.bell.setScale(isLate ? 1 + 0.06 * Math.max(0, Math.sin(ms / 80)) : 1);
  }

  private drawMinimap(escape: Escape, ms: number): void {
    const place = ({ x, y }: Point) => ({ x: MAP_AT.x + x * MINIMAP.scale, y: MAP_AT.y + 7 - MINIMAP.top + y * MINIMAP.scale });
    const you = place(escape.player);
    const goal = place(inFrontOf(roomNamed(currentGoal(escape).room)));
    const size = 7 + Math.sin(ms / 180) * 1.5;
    // The goal is a diamond and the player is a dot, so colour isn't needed to tell them apart.
    const diamond = ([[0, -size], [size, 0], [0, size], [-size, 0]] as const).map(([x, y]) => ({ x: goal.x + x, y: goal.y + y }));
    this.dots.clear().fillStyle(COLOURS.yellow).fillPoints(diamond, true).lineStyle(2, COLOURS.deep).strokePoints(diamond, true);
    this.dots.fillStyle(COLOURS.coral).fillCircle(you.x, you.y, 4.5).lineStyle(2, COLOURS.deep).strokeCircle(you.x, you.y, 4.5);
  }

  private drawButton(escape: Escape): void {
    const { phase, hidingIn } = escape;
    const nearby = roomNearby(escape);
    const isReady = hidingIn !== undefined || nearby !== undefined;
    const words = hidingIn ? 'Leave' : nearby && hasKey(escape, nearby.id) ? 'Take' : 'Hide';
    this.button.setVisible(phase === 'sneaking').setAlpha(isReady ? 1 : 0.45).setLabel(`${words} [Space]`);
    const { banners, ghosts } = STAGES[escape.stage];
    this.duckButton.setVisible(phase === 'sneaking' && !hidingIn && (banners ?? ghosts) !== undefined).setAlpha(escape.duckMs > 0 || escape.stuckMs > 0 ? 0.5 : 1);
  }

  private drawTags(escape: Escape, ms: number): void {
    const { hidingIn } = escape;
    const bounce = Math.sin(ms / 130) * 3;
    const nearby = roomNearby(escape);
    this.doorTag.say(nearby && (hasKey(escape, nearby.id) ? 'TAKE THE KEY' : 'HIDE HERE'));
    if (nearby) this.doorTag.setPosition(nearby.door.x * SCALE, nearby.door.y * SCALE - 72 + bounce);

    this.bar.clear();
    if (!hidingIn) {
      this.teacher.say(undefined);
      return;
    }
    const { seat, teacher, room } = interiorOf(hidingIn);
    const left = patienceOf(escape, hidingIn) / PATIENCE_MS;
    const speaker = teacher ?? inFrontOf(room);
    const [calm, curious, angry] = room.kind === 'wc' ? [undefined, 'Knock knock', 'BHAI! JALDI!'] : escape.stage === 3 ? ['Roll number 13...', 'You are... warm.', 'STAY FOREVER!'] : ['Blah blah blah...', 'Hmm? New face...', 'YOU AT THE BACK!'];
    this.teacher
      .say(left < 0.33 ? angry : left < 0.66 ? curious : calm, left < 0.33 ? COLOURS.coral : COLOURS.cream)
      .setPosition(speaker.x * SCALE, speaker.y * SCALE - 72 + (left < 0.33 ? Math.sin(ms / 30) * 2 : 0));
    const [x, y] = [seat.x * SCALE - 38, seat.y * SCALE - 88];
    this.bar.fillStyle(COLOURS.deep).fillRoundedRect(x - 4, y - 4, 84, 18, 9);
    this.bar.fillStyle(left < 0.33 ? COLOURS.coral : COLOURS.mint).fillRoundedRect(x, y, Math.max(10, 76 * left), 10, 5);
  }

  /** Points at the goal, from the edge of the screen if it is far away. */
  private drawGoal(escape: Escape, ms: number): void {
    const goal = currentGoal(escape);
    const front = inFrontOf(roomNamed(goal.room));
    const shut = this.shutFor(escape);
    const isShown = escape.phase === 'sneaking' && !escape.hidingIn && (shut !== '' || distance(front, escape.player) > 26);
    const { scrollX, scrollY } = this.scene.cameras.main;
    const [x, y] = [front.x * SCALE - scrollX, front.y * SCALE - scrollY - 62];
    const [atX, atY] = [Phaser.Math.Clamp(x, 84, SCREEN.width - 84), Phaser.Math.Clamp(y, 186, 424)];
    const isAway = atX !== x || atY !== y;
    const arrow = Math.abs(x - atX) > Math.abs(y - atY) ? (x > atX ? '→' : '←') : y > atY ? '↓' : '↑';
    const words = goal.kind === 'key' ? 'ROOF KEY' : escape.stage === 3 ? 'ROOF' : 'STAIRS UP';
    this.goalTag.say(isShown ? `${words} ${isAway ? `${arrow} ${Math.round(distance(front, escape.player) / 10.5)} m` : shut || '↓'}` : undefined);
    const side = this.goalTag.width / 2 + 10; // so that long words stay on the screen
    this.goalTag.setPosition(Phaser.Math.Clamp(atX, side, SCREEN.width - side), atY + Math.sin(ms / 200) * 4);
    placeLeft(this.objective.say(escape.phase === 'intro' ? undefined : goal.kind === 'key' ? FIND_KEY : `${FLOORS[escape.stage].goal}${shut && `  •  ${shut}`}`), 12);
  }

  /** Such as "OPENS IN 8 s", while the gate at the stairs is shut. */
  private shutFor(escape: Escape): string {
    const seconds = Math.ceil(gateMsLeft(escape) / 1000);
    return currentGoal(escape).kind === 'stairs' && seconds > 0 ? `OPENS IN ${seconds} s` : '';
  }
}

const placeLeft = (tag: Tag, left: number): Tag => tag.setX(left + tag.width / 2);

/** News that slides in on a slant, like the core's own raid. */
export function addBanner(scene: Phaser.Scene, words: string, y: number): Phaser.GameObjects.Container {
  const banner = scene.add.container(SCREEN.width / 2, y).setAngle(SLANT / 1.6);
  banner.add([
    scene.add.rectangle(0, 0, SCREEN.width + 160, 92, COLOURS.coral),
    addText(scene, 0, 0, words, { size: 62, colour: COLOURS.deep, isHeading: true }).setOrigin(0.5),
  ]);
  return banner.setScrollFactor(0, 0, true).setDepth(CARDS + 20);
}
