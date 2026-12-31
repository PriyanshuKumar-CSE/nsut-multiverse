import { TREE, paintRoundTree } from '../../core/hub-paint';
import { COLOURS } from '../../core/look';
import { makeInkPicture } from '../../core/picture';
import { SCREEN } from '../../core/screen';
import { Tag } from '../../core/tag';
import { COURTYARDS, HIDING_ROOMS, PLAN, SHUTTERS, isOpen, type Floor, type Point, type Shape } from './map';
import { boundsOfWall, paintBuilding, paintOneWall, type Crowd } from './paint-building';
import { BULBS, BULB_SIZE } from './spooky-pictures';
import { WALL, WALLS, solidOf, type Wall } from './walls';

/** Pixels for each unit of the plan. */
export const SCALE = 2.2;
/** From the floor up. The thumbstick is at 1000, over everything here. */
export const DEPTH = { ground: 0, floor: 1, light: 2, marks: 3, wall: 5, people: 10, weather: 190, words: 300 } as const;
/** People lower down the picture are drawn in front. */
export const depthAt = (y: number): number => DEPTH.people + y / 10;

const TILES = { across: 8, down: 4 } as const;
const TILE = { width: (PLAN.width * SCALE) / TILES.across, height: (PLAN.height * SCALE) / TILES.down } as const;
const RAILING = 0xf3ead2;

interface Front {
  readonly wall: Wall;
  readonly picture: Phaser.GameObjects.Image;
  readonly left: number;
  readonly right: number;
}

/** A part of the building that still needs painting. */
interface Job {
  readonly name: string;
  readonly middle: Point;
  readonly paint: () => void;
}
/** Parts this close to the player, in units, are painted before the first frame. */
const IN_VIEW = { across: 300, down: 200 } as const;
/** The top floor has its own picture, because nobody alive goes there after dark. */
const crowdOn = (floor: Floor): Crowd => (floor === 2 ? 'skeletons' : 'students');

/**
 * The building. It is painted once, and walls are painted again by themselves so that people can walk behind them.
 * Painting everything at once would freeze a phone for seconds, so the far parts are painted one by one while the player reads.
 */
export class BuildingView {
  private readonly fronts: Front[] = [];
  private readonly tiles: Record<Crowd, Phaser.GameObjects.Image[]> = { students: [], skeletons: [] };
  private readonly started = new Set<Crowd>();
  private crowd: Crowd = 'students';
  private jobs: Job[] = [];
  private readonly lights: readonly Phaser.GameObjects.Blitter[];
  private readonly charms: readonly Phaser.GameObjects.Image[];
  private readonly trees: readonly { readonly at: Point; readonly picture: Phaser.GameObjects.Image }[];
  private readonly floorArt: Phaser.GameObjects.Graphics;
  private repairs?: Tag;

  constructor(private readonly scene: Phaser.Scene, player: Point) {
    this.jobs = this.plan(this.frontJobs(), player);
    this.lights = this.addLights();
    this.charms = this.addCharms();
    this.trees = this.addTrees();
    this.floorArt = scene.add.graphics().setDepth(DEPTH.floor);
  }

  /** Paints what can be seen from here now. Returns the rest, nearest first. */
  private plan(jobs: readonly Job[], player: Point): Job[] {
    const far = ({ middle }: Job) => Math.hypot(middle.x - player.x, middle.y - player.y);
    return [...jobs]
      .sort((a, b) => far(a) - far(b))
      .filter(({ name, middle, paint }) => {
        const isInView = Math.abs(middle.x - player.x) < IN_VIEW.across && Math.abs(middle.y - player.y) < IN_VIEW.down;
        const isReady = this.scene.textures.exists(name); // from an earlier attempt
        if (isInView || isReady) paint();
        return !isInView && !isReady;
      });
  }

  private planTiles(crowd: Crowd, player: Point): void {
    if (this.started.has(crowd)) return;
    this.started.add(crowd);
    // These are the slow ones, so they go first, while the card is still up.
    this.jobs.unshift(...this.plan(this.tileJobs(crowd), player));
  }

  /** Strings of coloured bulbs along the corridor walls, for the fest. */
  private addLights(): Phaser.GameObjects.Blitter[] {
    // Over the sunset, so that they glow.
    const strings = BULBS.map((_, index) => this.scene.add.blitter(0, 0, `blocks-bulb-${index}`).setDepth(DEPTH.weather + 1));
    for (const wall of WALLS) {
      const middle = { x: (wall.from.x + wall.to.x) / 2, y: (wall.from.y + wall.to.y) / 2 };
      if (wall.kind === 'glass' || wall.isOutside || !isOpen(1, middle.x, middle.y + 10)) continue;
      for (const { from, to } of solidOf(wall).sides) {
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        if (length < 16) continue;
        const bulbs = Math.round(length / 7);
        for (let bulb = 0; bulb <= bulbs; bulb++) {
          const along = bulb / bulbs;
          const sag = Math.abs(Math.sin((along * length * Math.PI) / 28)) * 3;
          const x = (from.x + (to.x - from.x) * along) * SCALE;
          const y = (from.y + (to.y - from.y) * along - WALL.tall + 1 + sag) * SCALE;
          strings[bulb % strings.length]!.create(x - BULB_SIZE / 2, y - BULB_SIZE / 2);
        }
      }
    }
    return strings;
  }

  /** Lemon and chillies over every classroom door on the top floor. */
  private addCharms(): Phaser.GameObjects.Image[] {
    return HIDING_ROOMS.map(({ door }) =>
      this.scene.add.image((door.x + 9) * SCALE, (door.y - WALL.tall - 1) * SCALE, 'blocks-charm').setOrigin(0.5, 0).setDepth(DEPTH.wall + 0.5),
    );
  }

  /** Bulbs take turns, and charms sway in a wind that nobody can feel. */
  animate(ms: number): void {
    this.lights.forEach((string, index) => string.setAlpha(0.6 + 0.4 * Math.sin(ms / 260 + index * 1.6)));
    if (this.crowd === 'skeletons') this.charms.forEach((charm, index) => charm.setAngle(Math.sin(ms / 420 + index) * 9));
  }

  /** Call every frame. Paints one more part, if any are left. */
  paintMore(): void {
    this.jobs.shift()?.paint();
  }

  private tileJobs(crowd: Crowd): Job[] {
    const jobs: Job[] = [];
    for (let across = 0; across < TILES.across; across++) {
      for (let down = 0; down < TILES.down; down++) {
        const name = `blocks-${crowd}-${across}-${down}`;
        const [x, y] = [across * TILE.width, down * TILE.height];
        const part = { left: x / SCALE, right: (x + TILE.width) / SCALE, top: y / SCALE, bottom: (y + TILE.height) / SCALE };
        const paint = () => {
          makeInkPicture(this.scene, name, TILE.width, TILE.height, (ink) => {
            ink.scale(SCALE, SCALE);
            ink.translate(-part.left, -part.top);
            paintBuilding(ink, part, crowd);
          });
          this.tiles[crowd].push(this.scene.add.image(x, y, name).setOrigin(0).setDepth(DEPTH.ground).setVisible(this.crowd === crowd));
        };
        jobs.push({ name, middle: { x: (part.left + part.right) / 2, y: (part.top + part.bottom) / 2 }, paint });
      }
    }
    return jobs;
  }

  private frontJobs(): Job[] {
    return WALLS.filter((wall) => wall.hidesPeople).map((wall, index) => ({
      name: `blocks-wall-${index}`,
      middle: { x: (wall.from.x + wall.to.x) / 2, y: (wall.from.y + wall.to.y) / 2 },
      paint: () => this.fronts.push(this.addFront(wall, `blocks-wall-${index}`)),
    }));
  }

  private addFront(wall: Wall, name: string): Front {
    const { left, right, top, bottom } = boundsOfWall(wall);
    makeInkPicture(this.scene, name, (right - left) * SCALE, (bottom - top) * SCALE, (ink) => {
      ink.scale(SCALE, SCALE);
      ink.translate(-left, -top);
      paintOneWall(ink, wall);
    });
    return { wall, left, right, picture: this.scene.add.image(left * SCALE, top * SCALE, name).setOrigin(0).setDepth(DEPTH.wall) };
  }

  private addTrees(): { at: Point; picture: Phaser.GameObjects.Image }[] {
    const size = 1.2;
    makeInkPicture(this.scene, 'blocks-tree', TREE.width * size, TREE.height * size, (ink) => {
      ink.scale(size, size);
      paintRoundTree(ink);
    });
    const spots = [[392, 398], [700, 398], [350, 446], [738, 446], [455, 545], [636, 545]].flatMap(([x, y]) => [{ x: x!, y: y! }, { x: 2004 - x!, y: y! - 15 }]);
    return spots.map((at) => ({
      at,
      picture: this.scene.add.image(at.x * SCALE, at.y * SCALE, 'blocks-tree').setOrigin(0.5, 0.97).setDepth(depthAt(at.y)),
    }));
  }

  /** The rooms are the same on every floor, but the courtyards, the repairs and the people are not. */
  showFloor(floor: Floor, player: Point): void {
    this.crowd = crowdOn(floor);
    this.planTiles(this.crowd, player);
    if (floor === 1) this.planTiles('skeletons', player); // ready before the player gets there
    for (const crowd of ['students', 'skeletons'] as const) for (const tile of this.tiles[crowd]) tile.setVisible(crowd === this.crowd);
    for (const string of this.lights) string.setVisible(floor === 1);
    for (const charm of this.charms) charm.setVisible(floor === 2);
    this.floorArt.clear();
    this.repairs?.destroy();
    this.repairs = undefined;
    for (const { picture } of this.trees) picture.setVisible(floor === 0);
    if (floor > 0) for (const shape of COURTYARDS) this.addDrop(shape, floor);
    for (const shape of SHUTTERS[floor]) this.addShutter(shape);
  }

  /** Looking down into the courtyard from above, with a railing to stop anyone who is tempted. */
  private addDrop(shape: Shape, floor: Floor): void {
    const art = this.floorArt;
    art.fillStyle(0x0e2b33, floor === 1 ? 0.5 : 0.66).fillPoints(scaled(shape), true);
    // Tops of the trees below.
    const middle = shape.reduce((sum, { x }) => sum + x, 0) / shape.length;
    for (const [x, y, size] of [[-120, 420, 15], [118, 420, 14], [-70, 510, 13], [72, 505, 15], [-24, 560, 9]] as const) {
      art.fillStyle(0x2f6b49, 0.75).fillCircle((middle + x) * SCALE, y * SCALE, size * SCALE);
      art.fillStyle(0x5f9d5c, 0.55).fillCircle((middle + x - 4) * SCALE, (y - 4) * SCALE, size * 0.6 * SCALE);
    }
    shape.forEach((from, index) => {
      const to = shape[(index + 1) % shape.length]!;
      const isTopEdge = to.x > from.x + 1; // these go clockwise
      if (isTopEdge) {
        // The thick edge of the floor.
        const edge = [from, to, { x: to.x, y: to.y + 11 }, { x: from.x, y: from.y + 11 }];
        art.fillStyle(0xb58a58, 1).fillPoints(scaled(edge), true).fillStyle(0x6b4a36, 0.5).fillPoints(scaled([{ x: from.x, y: from.y + 6 }, { x: to.x, y: to.y + 6 }, edge[2]!, edge[3]!]), true);
      }
      this.addRailing(from, to);
    });
  }

  private addRailing(from: Point, to: Point): void {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const posts = Math.max(1, Math.round(length / 14));
    const art = this.floorArt;
    for (let post = 0; post <= posts; post++) {
      const [x, y] = [(from.x + ((to.x - from.x) * post) / posts) * SCALE, (from.y + ((to.y - from.y) * post) / posts) * SCALE];
      art.lineStyle(4, 0x6f7f7c, 1).lineBetween(x, y, x, y - 17);
    }
    for (const [up, thick, colour] of [[9, 2, 0x9fb0ab], [17, 5, RAILING]] as const) {
      art.lineStyle(thick, colour, 1).lineBetween(from.x * SCALE, from.y * SCALE - up, to.x * SCALE, to.y * SCALE - up);
    }
  }

  private addShutter(shape: Shape): void {
    const xs = shape.map(({ x }) => x);
    const ys = shape.map(({ y }) => y);
    const x = ((Math.min(...xs) + Math.max(...xs)) / 2) * SCALE;
    const [top, bottom] = [Math.max(Math.min(...ys), 226) * SCALE, Math.max(...ys) * SCALE];
    const art = this.floorArt;
    art.fillStyle(0x3c2830, 0.25).fillRect(x - 6, top, 26, bottom - top);
    for (let y = top, stripe = 0; y < bottom; y += 20, stripe++) {
      art.fillStyle(stripe % 2 ? COLOURS.cream : COLOURS.coral).fillRect(x - 9, y - 16, 18, Math.min(20, bottom - y));
    }
    for (let y = top + 24; y < bottom; y += 58) {
      art.fillStyle(0x3b4a4a).fillRect(x - 13, y + 2, 26, 5).fillStyle(0xff7d3c).fillTriangle(x - 10, y + 2, x + 10, y + 2, x, y - 26);
      art.fillStyle(COLOURS.cream).fillRect(x - 6, y - 12, 12, 5);
    }
    this.repairs = new Tag(this.scene, x, (top + bottom) / 2, { size: 17, fill: COLOURS.yellow, colour: COLOURS.deep }).setDepth(DEPTH.words);
    this.repairs.say('REPAIRS\nSINCE 2019');
  }

  /** Puts each wall in front of whoever is just behind it, and hides what is off the screen. */
  sort(people: readonly Point[]): void {
    const { scrollX } = this.scene.cameras.main;
    const [from, to] = [scrollX / SCALE - 10, (scrollX + SCREEN.width) / SCALE + 10];
    for (const { wall, picture, left, right } of this.fronts) {
      const isOnScreen = right > from && left < to;
      picture.setVisible(isOnScreen);
      if (!isOnScreen) continue;
      const behind = people.filter((person) => isBehind(wall, person, left, right));
      picture.setDepth(behind.length > 0 ? depthAt(Math.max(...behind.map(({ y }) => y))) + 0.05 : DEPTH.wall);
    }
  }
}

/** Whether someone stands just behind a wall, or anything else that runs between two spots. */
export function isBehind({ from, to }: Pick<Wall, 'from' | 'to'>, { x, y }: Point, left: number, right: number): boolean {
  if (x < left - 9 || x > right + 9) return false;
  const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)];
  if (y < top - WALL.tall - 14 || y > bottom) return false;
  const across = to.x - from.x;
  if (Math.abs(across) < 3) return y < top;
  const along = Math.max(0, Math.min(1, (x - from.x) / across));
  return y < from.y + (to.y - from.y) * along;
}

const scaled = (shape: Shape) => shape.map(({ x, y }) => ({ x: x * SCALE, y: y * SCALE }));
