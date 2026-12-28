import Phaser from 'phaser';
import { NEEDED, type Attendance } from './attendance';
import { FINAL_PORTAL, HUB, LEAN, PORTALS, TREES, VIEW, isHiding, type HubPortal } from './hub-map';
import {
  ARCH,
  BEAM_WIDTH,
  CLIFF,
  TREE,
  paintArch,
  paintBeam,
  paintBuilding,
  paintIsland,
  paintPineTree,
  paintRoundTree,
} from './hub-paint';
import { makeInkPicture } from './picture';

// Things on the map are layered by the y of their feet, like the player. These go under all of them.
const LAYER = { stars: -20, island: -10, light: -5 } as const;

export interface Campus {
  /** Call every frame. A building fades while the player is behind it. */
  revealPlayer(player: { x: number; y: number }): void;
}

export function drawCampus(scene: Phaser.Scene): Campus {
  scene.cameras.main.setBackgroundColor('#1b1140');
  drawStars(scene);
  makeInkPicture(scene, 'hub-island', HUB.width, HUB.height + CLIFF, paintIsland);
  scene.add.image(0, 0, 'hub-island').setOrigin(0).setDepth(LAYER.island);
  drawTrees(scene);

  const buildings = PORTALS.map((portal) => {
    drawArch(scene, portal, 1, true);
    drawLight(scene, portal, 1, 92);
    return { portal, picture: drawBuilding(scene, portal) };
  });
  return {
    revealPlayer: (player) => {
      for (const { portal, picture } of buildings) {
        const wanted = isHiding(portal, player) ? 0.45 : 1;
        picture.setAlpha(Phaser.Math.Linear(picture.alpha, wanted, 0.2));
      }
    },
  };
}

function drawStars(scene: Phaser.Scene): void {
  for (let star = 0; star < 80; star++) {
    const x = Phaser.Math.Between(VIEW.x, VIEW.x + VIEW.width);
    const y = Phaser.Math.Between(VIEW.y, VIEW.y + VIEW.height);
    const brightness = Phaser.Math.FloatBetween(0.2, 0.9);
    scene.add.rectangle(x, y, 3, 3, 0xffffff, brightness).setDepth(LAYER.stars);
  }
}

function drawBuilding(scene: Phaser.Scene, portal: HubPortal): Phaser.GameObjects.Image {
  const { id, building, tall } = portal;
  const name = `hub-building-${id}`;
  makeInkPicture(scene, name, building.width + tall * LEAN, building.height + tall, (ink) =>
    paintBuilding(ink, portal),
  );
  const front = building.y + building.height / 2;
  return scene.add
    .image(building.x + building.width / 2, front, name)
    .setOrigin(1, 1)
    .setDepth(front);
}

function drawTrees(scene: Phaser.Scene): void {
  makeInkPicture(scene, 'hub-round-tree', TREE.width, TREE.height, paintRoundTree);
  makeInkPicture(scene, 'hub-pine-tree', TREE.width, TREE.height, paintPineTree);
  TREES.forEach(({ x, y }, index) => {
    const tree = scene.add
      .image(x, y + 8, index % 2 ? 'hub-pine-tree' : 'hub-round-tree')
      .setOrigin(0.5, 1)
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
export function drawFinalPortal(scene: Phaser.Scene, attendance: Attendance): void {
  const { x, y } = FINAL_PORTAL;
  const { isEnough } = attendance;
  const arch = { x, y: y + 14, colour: isEnough ? 0xffffff : 0x8d8d99 };
  drawArch(scene, arch, 1.45, isEnough);
  if (isEnough) drawLight(scene, { ...arch, colour: 0xfff2b0 }, 1.5, 300);
  else addMapText(scene, x, y - 28, `${NEEDED * 100}%`, 24).setDepth(arch.y - 11);
  // Above the tree and the buildings, so it can always be read.
  addMapText(scene, x, y - 104, 'FINAL PORTAL', 22).setDepth(HUB.height);
  addMapText(scene, x, y + 52, finalPortalStatus(attendance), 18);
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
  return scene.add
    .text(x, y, text, {
      fontFamily: 'monospace',
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#160c2e',
      strokeThickness: 5,
    })
    .setOrigin(0.5);
}

type PortalSpot = Pick<HubPortal, 'x' | 'y' | 'colour'>;

/** A stone arch, with the Portal turning inside it when it is open. */
function drawArch(scene: Phaser.Scene, { x, y, colour }: PortalSpot, scale: number, isOpen: boolean): void {
  const name = `hub-arch-${colour}`;
  makeInkPicture(scene, name, ARCH.width, ARCH.height, (ink) => paintArch(ink, colour));
  const stone = scene.add.image(-ARCH.middle, 4, name).setOrigin(0, 1);
  const arch = scene.add.container(x, y, [stone]).setScale(scale).setDepth(y - 12);
  if (isOpen) arch.add(scene.add.container(0, -33, [drawSwirl(scene, colour)]).setScale(0.86, 1.1));
}

function drawSwirl(scene: Phaser.Scene, colour: number): Phaser.GameObjects.Graphics {
  const swirl = scene.add.graphics();
  for (let arm = 0; arm < 4; arm++) {
    for (let step = 0; step < 14; step++) {
      const angle = (arm * Math.PI) / 2 + step * 0.2;
      const away = 3 + step * 1.5;
      swirl.fillStyle(step % 3 === 0 ? 0xffffff : colour, 0.45 + step * 0.035);
      swirl.fillCircle(Math.cos(angle) * away, Math.sin(angle) * away, 1.2 + step * 0.2);
    }
  }
  scene.tweens.add({ targets: swirl, angle: 360, duration: 3200, repeat: -1 });
  return swirl;
}

/** Light on the ground, with a beam and sparks rising from it. */
function drawLight(scene: Phaser.Scene, { x, y, colour }: PortalSpot, scale: number, tall: number): void {
  const name = `hub-beam-${colour}`;
  makeInkPicture(scene, name, BEAM_WIDTH, tall, (ink) => paintBeam(ink, colour, tall));
  const pool = scene.add.ellipse(x, y + 8, 108 * scale, 40 * scale, colour, 0.5).setDepth(LAYER.light);
  const beam = scene.add
    .image(x, y + 14, name)
    .setOrigin(0.5, 1)
    .setScale(scale, 1)
    .setAlpha(0.26) // faint, so the Portal behind it stays clear
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(y - 11);
  const breathe = { duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  scene.tweens.add({ targets: pool, alpha: 0.5, ...breathe });
  scene.tweens.add({ targets: beam, alpha: 0.12, ...breathe });

  for (let index = 0; index < 5 * scale; index++) {
    const across = Phaser.Math.Between(-28, 28) * scale;
    const spark = scene.add.rectangle(x + across, y, 3, 3, index % 2 ? 0xffffff : colour).setDepth(y - 10);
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
