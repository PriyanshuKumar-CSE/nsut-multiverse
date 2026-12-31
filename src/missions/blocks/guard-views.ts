import { AVATAR_ORIGIN } from '../../core/avatar-art';
import { COLOURS } from '../../core/look';
import { Tag } from '../../core/tag';
import { DEPTH, SCALE, depthAt } from './building-view';
import { MUTTERS, SHOUTS, STUCK_SHOUTS } from './lines';
import { SIGHT, STAGES, type Escape, type Guard } from './logic';
import { seeUntil } from './map';
import { officerPicture, officerStep } from './pictures';

const CALM = 0xffd45c;
const ANGRY = 0xff5b45;
const RAYS = 16;
/** The light is brightest near the torch. */
const RINGS = [1, 0.72, 0.44] as const;
/** How long the !! takes to pop up. */
const POP_MS = 160;

interface GuardView {
  readonly officer: Phaser.GameObjects.Image;
  readonly words: Tag;
  readonly tangle: Phaser.GameObjects.Image;
}

const isAngry = ({ mode }: Guard): boolean => mode === 'alert' || mode === 'chase';

/** Draws every guard, the light of their torch, and what they are shouting. */
export class GuardViews {
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly views = new Map<number, GuardView>();

  constructor(private readonly scene: Phaser.Scene) {
    this.light = scene.add.graphics().setDepth(DEPTH.light);
  }

  /** At night the torches shine through the dark. */
  setNight(isNight: boolean): void {
    this.light.setDepth(isNight ? DEPTH.weather + 1 : DEPTH.light);
  }

  draw(escape: Escape): void {
    const { guards } = escape;
    this.light.clear();
    for (const guard of guards) {
      this.drawLight(escape, guard);
      this.drawGuard(guard, escape.stage === 3);
    }
    for (const [id, { officer, words, tangle }] of this.views) {
      if (guards.some((guard) => guard.id === id)) continue;
      officer.destroy();
      words.destroy();
      tangle.destroy();
      this.views.delete(id);
    }
  }

  /** The light stops at walls, because the rules use the same sums. */
  private drawLight({ stage }: Escape, guard: Guard): void {
    if (guard.mode === 'leave' || guard.mode === 'stuck') return;
    const colour = isAngry(guard) ? ANGRY : CALM;
    const edge = Array.from({ length: RAYS + 1 }, (_, ray) => {
      const angle = guard.facing - SIGHT.side + (2 * SIGHT.side * ray) / RAYS;
      return { angle, far: seeUntil(STAGES[stage].floor, guard, angle, SIGHT.far) };
    });
    const cone = (reach: number) => [
      { x: guard.x * SCALE, y: guard.y * SCALE },
      ...edge.map(({ angle, far }) => {
        const near = Math.min(far, SIGHT.far * reach);
        return { x: (guard.x + Math.cos(angle) * near) * SCALE, y: (guard.y + Math.sin(angle) * near) * SCALE };
      }),
    ];
    for (const ring of RINGS) this.light.fillStyle(colour, isAngry(guard) ? 0.22 : 0.19).fillPoints(cone(ring), true);
    // An outline, so that the edge doesn't depend on colour.
    this.light.lineStyle(isAngry(guard) ? 4 : 2.5, colour, 0.95).strokePoints(cone(1), true);
  }

  private drawGuard(guard: Guard, isHaunted: boolean): void {
    const { officer, words, tangle } = this.views.get(guard.id) ?? this.add(guard.id);
    const { mode, modeMs, facing } = guard;
    const isWalking = mode === 'patrol' || mode === 'return' || mode === 'chase' || (mode === 'investigate' && modeMs > 500);
    const isStuck = mode === 'stuck';
    const shake = isStuck ? Math.sin(modeMs / 26) * 4 : 0;
    const time = mode === 'chase' ? modeMs * 1.7 : modeMs;
    const jump = mode === 'alert' ? Math.sin(Math.min(1, modeMs / 260) * Math.PI) * 15 : 0;
    officer
      .setTexture(officerPicture(this.scene, officerStep(time, isWalking)))
      .setPosition(guard.x * SCALE + shake, guard.y * SCALE - jump)
      .setDepth(depthAt(guard.y))
      .setAngle(mode === 'chase' ? Math.sin(time / 70) * 5 : 0)
      .setAlpha(mode === 'leave' ? Math.max(0, 1 - modeMs / 900) : 1);
    if (Math.abs(Math.cos(facing)) > 0.2) officer.setFlipX(Math.cos(facing) < 0);
    words
      .say(isStuck ? STUCK_SHOUTS[isHaunted ? 'ghost' : 'banner'][guard.id % 2] : wordsOf(guard), isAngry(guard) ? COLOURS.coral : isStuck ? COLOURS.yellow : COLOURS.cream)
      .setPosition(officer.x, officer.y - 78)
      .setScale(mode === 'alert' ? Math.min(1.5, 0.4 + (modeMs / POP_MS) * 1.1) : 1);
    tangle.setVisible(isStuck && !isHaunted).setPosition(officer.x, officer.y + 2).setDepth(officer.depth + 0.02).setAngle(shake * 2);
  }

  private add(id: number): GuardView {
    const officer = this.scene.add.image(0, 0, officerPicture(this.scene, 'standing')).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);
    const words = new Tag(this.scene, 0, 0, { size: 15, colour: COLOURS.deep }).setDepth(DEPTH.words);
    const tangle = this.scene.add.image(0, 0, 'blocks-tangle').setOrigin(0.5, 1);
    const view = { officer, words, tangle };
    this.views.set(id, view);
    return view;
  }
}

function wordsOf({ id, mode, leg }: Guard): string | undefined {
  if (mode === 'alert') return '!!';
  if (mode === 'chase') return SHOUTS[(id * 3 + leg) % SHOUTS.length];
  if (mode === 'investigate') return 'What was that?';
  if (mode === 'search') return '?';
  return mode === 'leave' ? MUTTERS[id % MUTTERS.length] : undefined;
}
