import { COLOURS } from '../../core/look';
import { Tag } from '../../core/tag';
import { DEPTH, SCALE, depthAt, isBehind } from './building-view';
import type { Banner, Ghost } from './hurdles';
import { STAGES, bannersUp, type Escape } from './logic';
import { distance, type Point } from './map';
import { bannerPicture } from './spooky-pictures';

const WARN = { banner: 50, ghost: 85 } as const;

interface BannerView {
  readonly banner: Banner;
  readonly picture: Phaser.GameObjects.Image;
  readonly y: number;
  isFalling: boolean;
}
interface GhostView {
  readonly body: Phaser.GameObjects.Image;
  readonly halo: Phaser.GameObjects.Image;
  /** Rises when the player ducks. */
  lift: number;
}

/** Fest banners and ghosts, and the tag that says when to duck. */
export class HurdleViews {
  private banners: BannerView[] = [];
  private ghosts: GhostView[] = [];
  private readonly tag: Tag;

  constructor(private readonly scene: Phaser.Scene) {
    this.tag = new Tag(scene, 0, 0, { size: 17, fill: COLOURS.yellow, colour: COLOURS.deep, height: 30 }).setDepth(DEPTH.words + 2);
  }

  showFloor({ stage, ghosts }: Escape): void {
    for (const { picture } of this.banners) picture.destroy();
    for (const { body, halo } of this.ghosts) {
      body.destroy();
      halo.destroy();
    }
    this.banners = (STAGES[stage].banners ?? []).map((banner, index) => {
      const { name, x, y } = bannerPicture(this.scene, banner, index, SCALE);
      return { banner, y: y * SCALE, isFalling: false, picture: this.scene.add.image(x * SCALE, y * SCALE, name).setOrigin(0) };
    });
    this.ghosts = ghosts.map(() => ({
      halo: this.scene.add.image(0, 0, 'blocks-halo').setDepth(DEPTH.weather + 2),
      body: this.scene.add.image(0, 0, 'blocks-ghost').setOrigin(0.5, 0.95).setDepth(DEPTH.weather + 3),
      lift: 0,
    }));
  }

  /** The banner nearest to this spot flutters, or falls. */
  flutter(spot: Point): void {
    const view = [...this.banners].sort((a, b) => distance(middleOf(a.banner), spot) - distance(middleOf(b.banner), spot))[0];
    if (view) this.scene.tweens.add({ targets: view.picture, scaleY: { from: 0.86, to: 1 }, duration: 380, ease: 'Elastic.easeOut' });
  }

  draw(escape: Escape, ms: number, seconds: number, people: readonly Point[]): void {
    const { player, phase, hidingIn, duckMs, ghosts } = escape;
    const hanging = bannersUp(escape);
    for (const view of this.banners) {
      const { banner, picture, y } = view;
      const isUp = hanging.includes(banner);
      if (!isUp && !view.isFalling) {
        view.isFalling = true; // only once, or it would start again on every frame
        this.scene.tweens.killTweensOf(picture);
        this.scene.tweens.add({ targets: picture, y: y + 40, scaleY: 0.4, alpha: 0, duration: 420, ease: 'Sine.easeIn' });
      }
      const { from, to } = banner;
      const behind = people.filter((person) => isBehind(banner, person, from.x, to.x));
      const middle = middleOf(banner);
      picture.setDepth(behind.length > 0 ? depthAt(Math.max(...behind.map((person) => person.y))) + 0.06 : depthAt(Math.min(from.y, to.y)));
      if (isUp) picture.setY(y + Math.sin(ms / 500 + middle.x) * 1.5);
    }
    this.ghosts.forEach((view, index) => this.drawGhost(view, ghosts[index]!, ms, seconds));

    const canDuck = phase === 'sneaking' && !hidingIn && duckMs === 0 && escape.stuckMs === 0;
    const spot = canDuck ? this.nearest(hanging, ghosts, player) : undefined;
    this.tag.say(spot && 'DUCK! [C]');
    if (spot) this.tag.setPosition(spot.x * SCALE, spot.y * SCALE - spot.up).setScale(1 + 0.08 * Math.sin(ms / 70));
  }

  private nearest(banners: readonly Banner[], ghosts: readonly Ghost[], player: Point): (Point & { up: number }) | undefined {
    const spots = [
      ...banners.map((banner) => ({ ...middleOf(banner), up: 88, reach: WARN.banner })),
      ...ghosts.filter(({ awayMs, isOverhead }) => awayMs === 0 && !isOverhead).map(({ x, y }) => ({ x, y, up: 104, reach: WARN.ghost })),
    ];
    return spots.filter((spot) => distance(spot, player) < spot.reach).sort((a, b) => distance(a, player) - distance(b, player))[0];
  }

  private drawGhost(view: GhostView, { x, y, end, route, awayMs, isOverhead }: Ghost, ms: number, seconds: number): void {
    const { body, halo } = view;
    const isHere = awayMs === 0;
    view.lift += ((isOverhead ? 46 : 0) - view.lift) * Math.min(1, seconds * 14);
    const alpha = body.alpha + ((isHere ? 0.88 : 0) - body.alpha) * Math.min(1, seconds * 5);
    const bob = Math.sin(ms / 330 + route[0].x) * 7;
    if (isHere) {
      body.setPosition(x * SCALE + Math.sin(ms / 510) * 4, y * SCALE - 12 + bob - view.lift);
      body.setFlipX(route[end].x < x).setAngle(Math.sin(ms / 420) * 5);
      halo.setPosition(body.x, body.y - 38);
    }
    // Fades in and out like breath on a window.
    body.setScale(0.24).setAlpha(alpha * (0.93 + 0.07 * Math.sin(ms / 90)));
    halo.setAlpha(alpha).setScale(1.25 + 0.1 * Math.sin(ms / 240));
  }
}

const middleOf = ({ from, to }: Banner): Point => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
