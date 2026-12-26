import type Phaser from 'phaser';
import { NEEDED, type Attendance } from './attendance';
import { FINAL_PORTAL, HUB, PATHS, PORTALS, TREES, type HubPortal } from './hub-map';

// Plain shapes until the shared art pack is chosen.

export const PLAYER_TEXTURE = 'hub-player';
/** The player's position is their feet, 34 pixels down this 32 x 44 picture. */
export const PLAYER_ORIGIN = { x: 0.5, y: 34 / 44 } as const;

export function drawCampus(scene: Phaser.Scene): void {
  makePicture(scene, 'hub-campus', HUB.width, HUB.height, paintCampus);
  makePicture(scene, 'hub-tree', 52, 72, paintTree);

  scene.add.image(0, 0, 'hub-campus').setOrigin(0);
  for (const portal of PORTALS) {
    drawSign(scene, portal);
    drawPortal(scene, portal);
  }
  for (const { x, y } of TREES) {
    scene.add.image(x, y + 8, 'hub-tree').setOrigin(0.5, 1).setDepth(y + 8);
  }
}

/** Draws shapes once into a picture, which is much faster than redrawing them every frame. */
function makePicture(
  scene: Phaser.Scene,
  name: string,
  width: number,
  height: number,
  paint: (art: Phaser.GameObjects.Graphics) => void,
): void {
  if (scene.textures.exists(name)) return;
  const art = scene.make.graphics({}, false);
  paint(art);
  art.generateTexture(name, width, height);
  art.destroy();
}

function paintCampus(art: Phaser.GameObjects.Graphics): void {
  art.fillStyle(0x2f6b3f).fillRect(0, 0, HUB.width, HUB.height);
  art.fillStyle(0x3a7d4b);
  for (let y = 0; y < HUB.height; y += 40) {
    for (let x = (y / 40) % 2 === 0 ? 0 : 40; x < HUB.width; x += 80) art.fillRect(x, y, 40, 40);
  }
  art.fillStyle(0xcdb78a);
  for (const { x, y, width, height } of PATHS) {
    art.fillRect(x - width / 2, y - height / 2, width, height);
  }
  for (const { building, colour } of PORTALS) {
    const { width, height } = building;
    const left = building.x - width / 2;
    const top = building.y - height / 2;
    art.fillStyle(0x000000, 0.25).fillRect(left + 6, top + 8, width, height);
    art.fillStyle(0xe9dfc9).fillRect(left, top, width, height);
    art.fillStyle(colour).fillRect(left, top, width, 14);
    art.fillStyle(0x46618a);
    for (let column = 0; column < 5; column++) art.fillRect(left + 16 + column * 35, top + 26, 20, 22);
    art.fillStyle(0x1d1238).fillRect(left, top + 60, width, 40);
  }
}

function paintTree(art: Phaser.GameObjects.Graphics): void {
  art.fillStyle(0x6b4a2b).fillRect(20, 50, 12, 22);
  art.fillStyle(0x1f4d2c).fillCircle(26, 26, 26);
  art.fillStyle(0x2c6a3d).fillCircle(20, 20, 16);
}

function drawSign(scene: Phaser.Scene, { building, sign }: HubPortal): void {
  scene.add
    .text(building.x, building.y + 30, sign, {
      fontFamily: 'monospace',
      fontSize: '28px',
      fontStyle: 'bold',
      color: '#ffffff',
    })
    .setOrigin(0.5);
}

/** Bigger than the others, and grey until the player has enough Attendance. */
export function drawFinalPortal(scene: Phaser.Scene, attendance: Attendance): void {
  const { x, y } = FINAL_PORTAL;
  if (attendance.isEnough) {
    drawPortal(scene, { x, y, colour: 0xffffff }, 1.3);
  } else {
    scene.add.circle(x, y, 40, 0x8d8d99);
    scene.add.circle(x, y, 32, 0x4a4a55);
    addMapText(scene, x, y, `${NEEDED * 100}%`, 24);
  }
  addMapText(scene, x, y - 58, 'FINAL PORTAL', 22);
  addMapText(scene, x, y + 54, finalPortalStatus(attendance), 18);
}

function finalPortalStatus({ isEnough, playable, winsLeft }: Attendance): string {
  if (isEnough) return 'Open!';
  if (playable === 0) return 'Closed for now';
  return winsLeft === 1 ? 'Opens after 1 more win' : `Opens after ${winsLeft} more wins`;
}

function addMapText(scene: Phaser.Scene, x: number, y: number, text: string, size: number): void {
  scene.add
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

function drawPortal(
  scene: Phaser.Scene,
  { x, y, colour }: Pick<HubPortal, 'x' | 'y' | 'colour'>,
  scale = 1,
): void {
  scene.add.circle(x, y, 32, colour, 0.35).setScale(scale);
  scene.add.circle(x, y, 25, 0x160c2e).setScale(scale);
  const swirl = scene.add.graphics({ x, y }).setScale(scale);
  for (const turn of [0, 1, 2]) {
    const start = (turn * Math.PI * 2) / 3;
    swirl.lineStyle(5, colour).beginPath().arc(0, 0, 19, start, start + 1.4).strokePath();
    swirl.lineStyle(4, 0xffffff).beginPath().arc(0, 0, 9, start + 1, start + 2.2).strokePath();
  }
  scene.tweens.add({ targets: swirl, angle: 360, duration: 3000, repeat: -1 });
}

export function makePlayerPicture(scene: Phaser.Scene): void {
  makePicture(scene, PLAYER_TEXTURE, 32, 44, (art) => {
    art.fillStyle(0x000000, 0.3).fillEllipse(16, 41, 24, 6);
    art.fillStyle(0x26324f).fillRect(9, 32, 6, 10).fillRect(17, 32, 6, 10);
    art.fillStyle(0xff5a7a).fillRect(6, 18, 20, 16);
    art.fillStyle(0x3b1f7a).fillRect(3, 19, 5, 13);
    art.fillStyle(0xf2b98a).fillRect(8, 4, 16, 15);
    art.fillStyle(0x2b1a10).fillRect(7, 1, 18, 6).fillRect(12, 11, 3, 3).fillRect(19, 11, 3, 3);
  });
}
