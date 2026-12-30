import Phaser from 'phaser';
import { attendanceOf, type Attendance } from './attendance';
import { SKY, drawCampus } from './hub-art';
import { HUB, PORTALS } from './hub-map';
import { COLOURS, css } from './look';
import { missions } from './missions';
import { makeInkPicture } from './picture';
import { playerProgress } from './player-progress';
import { SCREEN } from './screen';

export interface CampusView {
  /** A spot on the map, or a Dimension to look at its building. */
  at: { x: number; y: number } | string;
  /** Where that spot appears on the screen. */
  on: { x: number; y: number };
  zoom: number;
  /** Darkens the left side for words, or all of it for panels. */
  shade?: 'left' | 'all';
  /** Slowly slides the campus to the left and back by this much. */
  drift?: number;
  /** Shows the Final Portal open, whatever the player's Attendance. */
  isFinalPortalOpen?: boolean;
}

/** To the right of the words. */
const BESIDE_WORDS = { x: 715, y: 300 } as const;

export const viewOfBuilding = (dimensionId: string): CampusView => ({ at: dimensionId, on: BESIDE_WORDS, zoom: 2 });

/**
 * Shows the real Hub behind a screen. Call it first in create(), so everything else goes in front.
 * It is drawn once into a still picture, because drawing the whole campus every frame is slow without a graphics card.
 */
export function showCampusBehind(scene: Phaser.Scene, view: CampusView): void {
  const attendance = attendanceOf(missions, playerProgress.read().won);
  drawCampus(scene, view.isFinalPortalOpen ? open(attendance) : attendance);

  const { x, y } = placeOnMap(view.at);
  const { zoom, on, shade, drift = 0 } = view;
  const picture = scene.make.renderTexture({ width: SCREEN.width + drift, height: SCREEN.height }, false).setOrigin(0);
  picture.camera
    .setZoom(zoom)
    .centerOn(x - (on.x - picture.width / 2) / zoom, y - (on.y - picture.height / 2) / zoom);
  scene.children.depthSort();
  const campus = [...scene.children.list];
  picture.fill(SKY).draw(campus);
  picture.camera.setZoom(1).setScroll(0);
  if (shade === 'all') picture.fill(COLOURS.deep, 0.88);
  if (shade === 'left' && !drift) picture.draw(makeLeftShade(scene));
  scene.tweens.killAll();
  for (const thing of campus) thing.destroy();

  scene.add.existing(picture);
  if (!drift) return;
  if (shade === 'left') shadeLeft(scene); // stays in place while the campus slides
  scene.tweens.add({ targets: picture, x: -drift, duration: 14_000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

const open = (attendance: Attendance): Attendance => ({ ...attendance, isEnough: true });

function placeOnMap(at: CampusView['at']): { x: number; y: number } {
  if (typeof at !== 'string') return at;
  const portal = PORTALS.find(({ id }) => id === at);
  // The sample isn't a Dimension, so it shows the middle of campus.
  return portal ? { x: portal.x, y: portal.y - 45 } : { x: HUB.width / 2, y: HUB.height / 2 };
}

/** Makes the left side dark enough to read words on. */
export function shadeLeft(scene: Phaser.Scene): void {
  scene.add.image(0, 0, makeLeftShade(scene)).setOrigin(0);
}

function makeLeftShade(scene: Phaser.Scene): string {
  const [name, width] = ['shade-left', SCREEN.width * 0.78];
  makeInkPicture(scene, name, width, SCREEN.height, (ink) => {
    const shade = ink.createLinearGradient(0, 0, width, 0);
    shade.addColorStop(0, `${css(COLOURS.deep)}f7`);
    shade.addColorStop(0.54, `${css(COLOURS.deep)}db`);
    shade.addColorStop(1, `${css(COLOURS.deep)}00`);
    ink.fillStyle = shade;
    ink.fillRect(0, 0, width, SCREEN.height);
  });
  return name;
}
