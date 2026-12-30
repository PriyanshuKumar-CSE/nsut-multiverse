import Phaser from 'phaser';
import { AVATAR_ORIGIN, avatarPicture, walkingStep } from '../../core/avatar-art';
import { Button } from '../../core/button';
import { currentPlayer } from '../../core/current-player';
import { COLOURS } from '../../core/look';
import { MissionScene } from '../../core/mission';
import { addMovement } from '../../core/movement';
import { DEFAULT_AVATAR, type AvatarId } from '../../core/player';
import { PLAYER_BUTTON, SCREEN } from '../../core/screen';
import { addText } from '../../core/text';
import { CROWD_LOOKS, GRASS, PERSON_ORIGIN, addBuilding, addFurniture, depthAt, personPicture, type PersonName } from './art';
import { CORRIDORS, CORRIDOR_HEIGHT, FURNITURE, WORLD, insideOf, type Box, type Point } from './building';
import { FloorPlan } from './floor-plan';
import { Label } from './label';
import {
  lecturerSeconds,
  newSearch,
  placesBeside,
  score,
  tick,
  titleFor,
  type Directions,
  type Search,
} from './logic';

const INTRO = {
  1: 'Read the door numbers. The map can help.\nGet in before the time runs out.',
  2: 'Crowds now block some corridors.\nAnd keep an eye on the class group...',
  3: 'Two seniors give directions, but one ALWAYS lies.\nGet in before the lecturer does!',
} as const;
const SENIORS = ['Bunty bhaiya', 'Pinky didi'] as const;
const CORRIDOR_NAMES = ['Top corridor', 'Middle corridor', 'Bottom corridor'] as const;
const CROWD_EXCUSES = ['Group selfie. Take 14.', 'Someone said free samosas.', 'Is this the ID card line?', 'Reel in progress.'] as const;
const SEATED = ['You got in! Nobody looked up.', 'You got in! Attendance: done. Learning: no.'] as const;

/** Everything on the glass, above the building and everyone in it. The thumbstick, at 1000, is over the map. */
const GLASS = { map: 990, labels: 5010, banner: 5020 } as const;
/** Names and speech, above people and furniture but under the thumbstick. */
const SPEECH = 900;
const HURRY_MS = 10_000;
const NEWS_Y = { usual: 174, overMap: 516 } as const;

/** What the camera looks at. It stays still in a corridor, so the signs on both sides fit on the screen, and only moves up or down in a passage. */
function viewOf({ x, y }: Point): Point {
  const above = [...CORRIDORS].reverse().find(({ top }) => y >= top) ?? CORRIDORS[0];
  const below = CORRIDORS.find(({ top }) => top > y);
  const pastCorridor = y - above.top - CORRIDOR_HEIGHT;
  if (!below || pastCorridor <= 0) return { x, y: above.top + VIEW_BELOW_TOP };
  const passage = below.top - above.top - CORRIDOR_HEIGHT;
  return { x, y: above.top + VIEW_BELOW_TOP + (pastCorridor / passage) * (below.top - above.top) };
}
const VIEW_BELOW_TOP = 22;

export class ApjScene extends MissionScene {
  private search!: Search;
  private avatar!: AvatarId;
  private direction!: () => Phaser.Math.Vector2;

  private view!: Phaser.Math.Vector2;
  private player!: Phaser.GameObjects.Sprite;
  /** How long the player has been walking without stopping, for the steps. */
  private walkedMs!: number;
  private lecturer!: Phaser.GameObjects.Image;
  private lecturerName!: Phaser.GameObjects.Text;
  private sorry!: Label;
  /** Crowds and seniors, who are different in each stage. */
  private others!: Phaser.GameObjects.GameObject[];

  private roomLabel!: Label;
  private timeLabel!: Label;
  private lecturerLabel!: Label;
  private seniorLabels!: Label[];
  private news!: Label;
  private map!: FloorPlan;
  private banner!: Phaser.GameObjects.Container;
  private bannerStage!: Phaser.GameObjects.Text;
  private bannerRoom!: Phaser.GameObjects.Text;
  private bannerHint!: Phaser.GameObjects.Text;

  // Set everything up here, not above: create() runs again on every retry.
  create(): void {
    this.search = newSearch(this.startStage, this.isDemo, Math.random);
    this.avatar = currentPlayer.read()?.avatar ?? DEFAULT_AVATAR;
    this.others = [];

    this.cameras.main.setBackgroundColor(GRASS).setBounds(0, 0, WORLD.width, WORLD.height);
    addBuilding(this);
    for (const piece of FURNITURE) addFurniture(this, piece);
    this.addPeople();
    this.addGlass();
    this.direction = addMovement(this);

    this.beginStage();
    this.view = new Phaser.Math.Vector2();
    this.draw(0);
    this.cameras.main.startFollow(this.view, true, 0.15, 0.15).centerOn(this.view.x, this.view.y);
  }

  // delta stops while the Mission is paused. The walking picture uses it too.
  override update(_time: number, delta: number): void {
    if (this.search.status !== 'playing') return;
    const before = this.search;
    this.search = tick(before, delta, this.direction());
    if (this.search.stage !== before.stage) this.beginStage();
    if (this.search.wrongDoors > before.wrongDoors) this.cameras.main.shake(180, 0.006);
    if (this.search.room !== before.room) this.bounce(this.roomLabel);
    this.draw(delta);
    if (this.search.status !== 'playing') this.end();
  }

  private bounce(thing: Phaser.GameObjects.Container): void {
    this.tweens.killTweensOf(thing);
    this.tweens.add({ targets: thing, scale: { from: 1.3, to: 1 }, duration: 500, ease: 'Back.easeOut' });
  }

  private end(): void {
    this.finish({
      outcome: this.search.status === 'won' ? 'win' : 'lose',
      score: score(this.search),
      titleId: titleFor(this.search),
      reason: this.reason(),
    });
  }

  private reason(): string {
    const { status, room, wrongDoors, lostTo } = this.search;
    if (status === 'won') return `You found APJ ${room.id} in time. The class was cancelled yesterday.`;
    if (lostTo === 'lecturer') return 'The lecturer got in first, and locked the door with a smile.';
    if (wrongDoors >= 3) return `You visited ${wrongDoors} other classes. One of them gave you homework.`;
    return `The class in APJ ${room.id} is over. You are still in the corridor.`;
  }

  // ---- Drawing: these run every frame, and only show what the rules say. ----

  private draw(delta: number): void {
    this.drawPlayer(delta);
    this.drawLecturer();
    this.drawLabels();
    this.map.showPeople(this.search.player, this.search.lecturer);
  }

  private drawPlayer(delta: number): void {
    const { player, isWalking, phase, room } = this.search;
    this.walkedMs = isWalking ? this.walkedMs + delta : 0;
    const isIn = phase === 'seated';
    const at = isIn ? insideOf(room) : player;
    const step = walkingStep(this.walkedMs, isWalking);
    const { x } = this.direction();
    this.player
      .setTexture(avatarPicture(this, this.avatar, { step }))
      .setPosition(at.x, at.y)
      .setDepth(depthAt(at.y))
      .setAlpha(Phaser.Math.Linear(this.player.alpha, isIn ? 0 : 1, 0.15))
      .setAngle(isWalking ? Math.sin(this.walkedMs / 70) * 2 : 0);
    if (isWalking && x !== 0) this.player.setFlipX(x < 0);
    this.sorry.setPosition(player.x, player.y - 88);
    this.view.copy(viewOf(player));
  }

  private drawLecturer(): void {
    const { lecturer, phaseMs, phase } = this.search;
    this.lecturer.setVisible(lecturer !== undefined);
    this.lecturerName.setVisible(lecturer !== undefined);
    if (!lecturer) return;
    const bob = phase === 'searching' ? Math.abs(Math.sin(phaseMs / 160)) * 4 : 0;
    this.lecturer.setPosition(lecturer.x, lecturer.y - bob).setDepth(depthAt(lecturer.y));
    this.lecturerName.setPosition(lecturer.x, lecturer.y - 74);
  }

  private drawLabels(): void {
    const { phase, room, timeLeft, message, seniors, stage } = this.search;
    this.roomLabel.say(`YOUR ROOM: APJ ${room.id}`);
    const seconds = Math.ceil(timeLeft / 1000);
    const isHurry = timeLeft <= HURRY_MS;
    this.timeLabel.say(`0:${String(seconds).padStart(2, '0')}${isHurry ? ' !' : ''}`).paint(isHurry ? 0xb23c22 : COLOURS.deep);

    const lecturerIn = lecturerSeconds(this.search);
    this.lecturerLabel.say(lecturerIn === undefined ? undefined : `Lecturer: ${lecturerIn} s`);
    this.seniorLabels.forEach((label, index) => {
      const directions = phase === 'intro' ? undefined : seniors?.say[index];
      label.say(directions && `${SENIORS[index]}: “${this.spoken(directions)}”`);
    });

    const isChanged = message?.kind === 'changed';
    if (phase === 'seated') this.news.say(SEATED[stage === 1 ? 0 : 1]);
    else this.news.say(isChanged ? `CLASS GROUP: Room changed! Now APJ ${room.id}. Sorry.` : undefined);
    this.news.paint(isChanged ? COLOURS.sign : 0x1a7560);
    this.sorry.say(message?.kind === 'wrong' ? 'Sorry, wrong class.  -5 s' : undefined);

    this.banner.setVisible(phase === 'intro');
  }

  private spoken({ corridor, side }: Directions): string {
    return `${CORRIDOR_NAMES[corridor]}, ${side} side.`;
  }

  // ---- Each stage has its own crowds and seniors. ----

  private beginStage(): void {
    const { stage, crowds, player, room } = this.search;
    this.stageStarted(stage);
    for (const thing of this.others) {
      this.tweens.killTweensOf(thing);
      thing.destroy();
    }
    this.others = crowds.flatMap((crowd, index) => this.addCrowd(crowd, index));
    if (this.search.seniors) {
      placesBeside(player, crowds).forEach((place, index) => {
        this.others.push(this.addPerson(index === 0 ? 'senior-0' : 'senior-1', place), this.addName(place, SENIORS[index] ?? ''));
      });
    }
    this.map.showCrowds(crowds);
    this.showMap(false);

    this.bannerStage.setText(this.isDemo ? 'YOUR CLASS IS IN' : `STAGE ${stage} OF 3.  YOUR CLASS IS IN`);
    this.bannerRoom.setText(`APJ ${room.id}`);
    this.bannerHint.setText(INTRO[stage]);
  }

  private addCrowd(crowd: Box, index: number): Phaser.GameObjects.GameObject[] {
    const people: Phaser.GameObjects.GameObject[] = [];
    const [across, down] = [Math.round(crowd.width / 38), Math.max(2, Math.round(crowd.height / 42))];
    for (let place = 0; place < across * down; place++) {
      const [column, row] = [place % across, Math.floor(place / across)];
      const x = crowd.x + (column - (across - 1) / 2) * (crowd.width / across) + (row % 2 ? 6 : -6);
      const y = crowd.y - crowd.height / 2 + ((row + 0.8) * crowd.height) / down;
      const person = this.addPerson(CROWD_LOOKS[(place * 2 + row + index) % CROWD_LOOKS.length]!, { x, y });
      this.tweens.add({ targets: person, y: y - 5, duration: 320 + ((place * 67) % 260), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      people.push(person);
    }
    const excuse = CROWD_EXCUSES[(index * 2 + this.search.stage) % CROWD_EXCUSES.length]!;
    const bubble = new Label(this, {
      x: crowd.x, y: crowd.y - crowd.height / 2 - 62, width: 230, height: 36, size: 17, fill: COLOURS.cream, colour: COLOURS.deep,
    });
    return [...people, bubble.say(excuse).setDepth(SPEECH)];
  }

  private addPerson(name: PersonName, { x, y }: Point): Phaser.GameObjects.Image {
    return this.add.image(x, y, personPicture(this, name)).setOrigin(PERSON_ORIGIN.x, PERSON_ORIGIN.y).setDepth(depthAt(y));
  }

  private addName({ x, y }: Point, name: string): Phaser.GameObjects.Text {
    return addText(this, x, y - 74, name, { size: 14 }).setOrigin(0.5, 1).setStroke('#0b1f24', 5).setDepth(SPEECH);
  }

  // ---- Setting up: these run once, in create(). ----

  private addPeople(): void {
    const { player } = this.search;
    this.walkedMs = 0;
    this.player = this.add
      .sprite(player.x, player.y, avatarPicture(this, this.avatar))
      .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    this.setPlayer(this.player); // for Potato Mode
    this.lecturer = this.addPerson('lecturer', player);
    this.lecturerName = this.addName(player, 'THE LECTURER').setColor('#ff957a');
    this.sorry = new Label(this, {
      x: 0, y: 0, width: 250, height: 38, size: 18, fill: COLOURS.coral, colour: COLOURS.deep,
    }).setDepth(SPEECH + 1);
  }

  private addGlass(): void {
    this.map = new FloorPlan(this).setScrollFactor(0).setDepth(GLASS.map);
    const onGlass = (label: Label) => label.setScrollFactor(0).setDepth(GLASS.labels);
    const bar = { y: PLAYER_BUTTON.y, height: PLAYER_BUTTON.height };

    this.roomLabel = onGlass(
      new Label(this, { ...bar, x: 154, width: 280, size: 25, fill: COLOURS.yellow, colour: COLOURS.deep, isHeading: true }),
    );
    this.timeLabel = onGlass(new Label(this, { ...bar, x: 353, width: 102, size: 25 }));
    this.lecturerLabel = onGlass(new Label(this, { ...bar, x: 500, width: 176, size: 20, colour: COLOURS.coral }));
    this.seniorLabels = [245, 715].map((x) => onGlass(new Label(this, { x, y: 74, width: 462, height: 28, size: 17 })));
    this.news = onGlass(new Label(this, { x: SCREEN.width / 2, y: NEWS_Y.usual, width: 560, height: 44, size: 22 }));

    new Button(this, { ...PLAYER_BUTTON, label: 'Map [M]', textSize: 19, onPress: () => this.showMap(!this.map.visible) })
      .setScrollFactor(0)
      .setDepth(GLASS.labels);
    this.input.keyboard?.addKey('M').on('down', () => this.showMap(!this.map.visible));
    this.addBanner();
  }

  private showMap(isOpen: boolean): void {
    this.map.setVisible(isOpen);
    this.news.setY(isOpen ? NEWS_Y.overMap : NEWS_Y.usual); // never over the room numbers
  }

  private addBanner(): void {
    const back = this.add.graphics().fillStyle(COLOURS.deep, 0.96).fillRoundedRect(-310, -120, 620, 240, 18);
    this.bannerStage = addText(this, 0, -88, '', { size: 18, colour: COLOURS.mint, spacing: 2 }).setOrigin(0.5);
    this.bannerRoom = addText(this, 0, -26, '', { size: 78, colour: COLOURS.yellow, isHeading: true }).setOrigin(0.5).setAngle(-3);
    this.bannerHint = addText(this, 0, 66, '', { size: 22, align: 'center' }).setOrigin(0.5).setLineSpacing(4);
    this.banner = this.add
      .container(SCREEN.width / 2, 300, [back, this.bannerStage, this.bannerRoom, this.bannerHint])
      .setScrollFactor(0)
      .setDepth(GLASS.banner);
  }
}
