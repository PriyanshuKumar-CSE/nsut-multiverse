import Phaser from 'phaser';
import { NEEDED, type Attendance } from './attendance';
import {
  FINAL_PORTAL,
  FINAL_PORTAL_SIGN,
  HUB,
  LEAN,
  PORTALS,
  TREES,
  VIEW,
  edges,
  isClearOfTopBar,
  isFinalPortalHiding,
  isHiding,
  type HubPortal,
} from './hub-map';
import {
  ARCH,
  BEAM_WIDTH,
  CLIFF,
  EAVES,
  SWIRL_SIZE,
  TREE,
  paintArch,
  paintBeam,
  paintBuilding,
  paintIsland,
  paintPineTree,
  paintRoundTree,
  paintSky,
  paintSwirl,
} from './hub-paint';
import { COLOURS, css } from './look';
import { makeInkPicture, type Ink } from './picture';
import { addText } from './text';

// Things on the map are layered by the y of their feet, like the player. These go under all of them.
const LAYER = { sky: -20, island: -10, light: -5 } as const;
/** The parts of a Portal, from back to front. All are behind a player who steps into it. */
const PORTAL_LAYER = { arch: -12, beam: -11, sparks: -10 } as const;

/** Around the edges of the map. */
export const SKY = 0x9fd0cc;

/** Tall things are painted at twice their size, because other screens show them close up. */
const SHARPNESS = 2;

type Spot = Pick<HubPortal, 'x' | 'y'>;

export interface Campus {
  /** Call every frame. Anything tall fades while the player is behind it. */
  revealPlayer(player: Spot): void;
  /** Call every frame. Hides words that would be under the labels at the top of the screen. */
  clearTopBar(topOfScreen: number): void;
}

export function drawCampus(scene: Phaser.Scene, attendance: Attendance): Campus {
  scene.cameras.main.setBackgroundColor(SKY);
  makeInkPicture(scene, 'hub-sky', VIEW.width, VIEW.height, paintSky);
  scene.add.image(VIEW.x, VIEW.y, 'hub-sky').setOrigin(0).setDepth(LAYER.sky);
  makeInkPicture(scene, 'hub-island', HUB.width, HUB.height + CLIFF, paintIsland);
  scene.add.image(0, 0, 'hub-island').setOrigin(0).setDepth(LAYER.island);
  drawTrees(scene);

  const buildings = PORTALS.map((portal) => {
    drawArch(scene, portal, { scale: 1, isOpen: true });
    drawLight(scene, portal, { scale: 1, tall: 92 });
    return { picture: drawBuilding(scene, portal), hides: (player: Spot) => isHiding(portal, player) };
  });
  const finalPortal = drawFinalPortal(scene, attendance);
  const tallThings = [
    ...buildings,
    { picture: finalPortal.arch, hides: isFinalPortalHiding },
  ];
  return {
    revealPlayer: (player) => {
      for (const { picture, hides } of tallThings) {
        const wanted = hides(player) ? 0.45 : 1;
        picture.setAlpha(Phaser.Math.Linear(picture.alpha, wanted, 0.2));
      }
    },
    clearTopBar: (topOfScreen) => {
      for (const { text, sign } of finalPortal.words) text.setVisible(isClearOfTopBar(sign, topOfScreen));
    },
  };
}

/** Paints at twice the size, so show it at a scale of 1 / SHARPNESS. */
function makeSharpPicture(scene: Phaser.Scene, name: string, width: number, height: number, paint: (ink: Ink) => void): void {
  makeInkPicture(scene, name, width * SHARPNESS, height * SHARPNESS, (ink) => {
    ink.scale(SHARPNESS, SHARPNESS);
    paint(ink);
  });
}

function drawBuilding(scene: Phaser.Scene, portal: HubPortal): Phaser.GameObjects.Image {
  const { id, building, tall } = portal;
  const name = `hub-building-${id}`;
  makeSharpPicture(scene, name, building.width + tall * LEAN + EAVES * 2, building.height + tall + EAVES * 2, (ink) =>
    paintBuilding(ink, portal, SHARPNESS),
  );
  const { right, bottom } = edges(building);
  return scene.add.image(right + EAVES, bottom + EAVES, name).setOrigin(1, 1).setScale(1 / SHARPNESS).setDepth(bottom);
}

function drawTrees(scene: Phaser.Scene): void {
  makeSharpPicture(scene, 'hub-round-tree', TREE.width, TREE.height, paintRoundTree);
  makeSharpPicture(scene, 'hub-pine-tree', TREE.width, TREE.height, paintPineTree);
  TREES.forEach(({ x, y }, index) => {
    const tree = scene.add
      .image(x, y + 8, index % 2 ? 'hub-pine-tree' : 'hub-round-tree')
      .setOrigin(0.5, 1)
      .setScale(1 / SHARPNESS)
      .setDepth(y + 8);
    scene.tweens.add({
      targets: tree,
      angle: { from: -1.2, to: 1.2 },
      duration: 1900 + x, // so they don't all sway together
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  });
}

/** Bigger than the others, and grey until the player has enough Attendance. */
function drawFinalPortal(scene: Phaser.Scene, attendance: Attendance) {
  const { x, y } = FINAL_PORTAL;
  const { isEnough } = attendance;
  const spot = { x, y: y + 14, colour: isEnough ? 0xffffff : 0x8d8d99 };
  const arch = drawArch(scene, spot, { scale: 1.45, isOpen: isEnough });
  if (isEnough) drawLight(scene, { ...spot, colour: 0xfff2b0 }, { scale: 1.5, tall: 300 });
  else addMapText(scene, x, y - 28, `${NEEDED * 100}%`, 24).setDepth(spot.y + PORTAL_LAYER.beam);
  // Above the tree and the buildings, so it can always be read.
  const { name, status } = FINAL_PORTAL_SIGN;
  const words = [
    { text: addMapText(scene, x, name.y, 'FINAL PORTAL', 22).setDepth(HUB.height), sign: name },
    { text: addMapText(scene, x, status.y, finalPortalStatus(attendance), 17), sign: status },
  ];
  return { arch, words };
}

function finalPortalStatus({ isEnough, playable, winsLeft }: Attendance): string {
  if (isEnough) return 'Open!';
  if (playable === 0) return 'Closed for now';
  return winsLeft === 1 ? 'Opens after 1 more win' : `Opens after ${winsLeft} more wins`;
}

/** Text that is easy to read over the map. */
export function addMapText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
): Phaser.GameObjects.Text {
  return addText(scene, x, y, text, { size }).setStroke(css(COLOURS.deep), 6).setOrigin(0.5);
}

type PortalSpot = Pick<HubPortal, 'x' | 'y' | 'colour'>;

/** A stone arch, with the Portal turning inside it when it is open. */
function drawArch(
  scene: Phaser.Scene,
  { x, y, colour }: PortalSpot,
  { scale, isOpen }: { scale: number; isOpen: boolean },
): Phaser.GameObjects.Container {
  const name = `hub-arch-${colour}`;
  makeSharpPicture(scene, name, ARCH.width, ARCH.height, (ink) => paintArch(ink, colour));
  const stone = scene.add.image(-ARCH.middle, 4, name).setOrigin(0, 1).setScale(1 / SHARPNESS);
  const arch = scene.add.container(x, y, [stone]).setScale(scale).setDepth(y + PORTAL_LAYER.arch);
  if (isOpen) arch.add(scene.add.container(0, -33, [drawSwirl(scene, colour)]).setScale(0.86, 1.1));
  return arch;
}

/** One picture that turns, because drawing its circles every frame is slow on phones. */
function drawSwirl(scene: Phaser.Scene, colour: number): Phaser.GameObjects.Image {
  const name = `hub-swirl-${colour}`;
  makeInkPicture(scene, name, SWIRL_SIZE, SWIRL_SIZE, (ink) => paintSwirl(ink, colour));
  // Painted at twice its size, so it stays sharp in the bigger Final Portal.
  const swirl = scene.add.image(0, 0, name).setScale(0.5);
  scene.tweens.add({ targets: swirl, angle: 360, duration: 3200, repeat: -1 });
  return swirl;
}

/** Light on the ground, with a beam and sparks rising from it. */
function drawLight(
  scene: Phaser.Scene,
  { x, y, colour }: PortalSpot,
  { scale, tall }: { scale: number; tall: number },
): void {
  const name = `hub-beam-${colour}-${tall}`;
  makeInkPicture(scene, name, BEAM_WIDTH, tall, (ink) => paintBeam(ink, colour, tall));
  const pool = scene.add.ellipse(x, y + 8, 108 * scale, 40 * scale, colour).setAlpha(0.26).setDepth(LAYER.light);
  const beam = scene.add
    .image(x, y + 14, name)
    .setOrigin(0.5, 1)
    .setScale(scale, 1)
    .setAlpha(0.12) // faint, so the Portal behind it stays clear
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(y + PORTAL_LAYER.beam);
  const breathe = { duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  scene.tweens.add({ targets: pool, alpha: 0.08, ...breathe });
  scene.tweens.add({ targets: beam, alpha: 0.05, ...breathe });

  for (let index = 0; index < 3 * scale; index++) {
    const across = Phaser.Math.Between(-28, 28) * scale;
    const spark = scene.add
      .rectangle(x + across, y, 3, 3, index % 2 ? 0xffffff : colour)
      .setDepth(y + PORTAL_LAYER.sparks);
    scene.tweens.add({
      targets: spark,
      y: y - tall,
      alpha: { from: 1, to: 0 },
      duration: Phaser.Math.Between(1500, 2800),
      delay: index * 420,
      repeat: -1,
    });
  }
}
