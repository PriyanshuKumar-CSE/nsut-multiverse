// The pictures of the building and everyone in it, and where they go.
// They were drawn once from 3D models, by a camera that looks down at the corridor and never turns.
// Whatever someone can stand behind is also a separate cut-out, so people can be drawn between them.

import type Phaser from 'phaser';
import { END_SEM_ROOM, LAB, ROOMS, VIVA_ROOM, heightAt, type Place, type Spot } from './building';
import { CORRIDOR_CUTOUTS, END_SEM_CUTOUTS, LAB_CUTOUTS, ROOM_CUTOUTS, VIVA_CUTOUTS, type Cutout } from './cutouts';
import type { Role } from './watchers';

const FOLDER = 'assets/missions/apj/';

interface Picture {
  readonly name: string;
  readonly cutouts: string;
  readonly spots: readonly Cutout[];
  /** Its top left corner. */
  readonly left: number;
  readonly top: number;
  /** Pixels for one step in the building. */
  readonly scale: number;
}

const CORRIDOR: Picture = { name: 'hall', cutouts: 'hall-front', spots: CORRIDOR_CUTOUTS, left: -1060, top: -400, scale: 270 / 8.3 };
const ROOM = { left: -336, top: -302, scale: 270 / 8.64 } as const;

function findPicture(place: Place): Picture {
  if (place === undefined) return CORRIDOR;
  const name = `room-${place}`;
  if (place === LAB) return { ...ROOM, name, cutouts: 'room-10-front', spots: LAB_CUTOUTS };
  if (place === VIVA_ROOM) return { ...ROOM, name, cutouts: 'room-7-front', spots: VIVA_CUTOUTS };
  if (place === END_SEM_ROOM) return { name, cutouts: 'room-11-front', spots: END_SEM_CUTOUTS, left: -384, top: -340, scale: 270 / 10.44 };
  return { ...ROOM, name, cutouts: 'room-1-front', spots: ROOM_CUTOUTS }; // the same furniture in all of these
}

const PICTURES = new Map([undefined, ...ROOMS.map(({ id }) => id)].map((place) => [place, findPicture(place)]));
export const pictureOf = (place: Place): Picture => PICTURES.get(place)!;

/** Names start with the folder, so they can't clash with another Mission's. */
export const texture = (name: string): string => `apj-${name}`;

const PEOPLE = ['player', 'guard', 'teacher', 'cctv'] as const;
const CELL = { frameWidth: 88, frameHeight: 84 } as const;
/** Where the feet are in each frame. */
export const FEET = { x: 40 / CELL.frameWidth, y: 60 / CELL.frameHeight } as const;

export function loadPictures(scene: Phaser.Scene): void {
  const rooms = Array.from({ length: 11 }, (_, index) => `room-${index + 1}`);
  for (const name of ['hall', 'hall-front', ...rooms, 'room-1-front', 'room-7-front', 'room-10-front', 'room-11-front']) {
    scene.load.image(texture(name), `${FOLDER}${name}.webp`);
  }
  for (const name of PEOPLE) scene.load.spritesheet(texture(name), `${FOLDER}${name}.webp`, CELL);
  scene.load.spritesheet(texture('items'), `${FOLDER}items.webp`, { frameWidth: 60, frameHeight: 60 });
}

/** Cuts the cut-outs out of their file, once. */
export function cutOut(scene: Phaser.Scene, { cutouts, spots }: Picture): void {
  const file = scene.textures.get(texture(cutouts));
  spots.forEach(([, , , left, top, width, height], index) => {
    if (!file.has(String(index))) file.add(String(index), 0, left, top, width, height);
  });
}

// ---- From the building to the picture ----

const TILT = { up: 18 / Math.hypot(18, 23), down: 23 / Math.hypot(18, 23) } as const;

const floorHeight = (place: Place, x: number): number => (place === undefined ? heightAt(x) : 0);

/** Where a spot is on the picture. `up` is how far it is above the floor. */
export function onPicture({ x, z }: Spot, place: Place, up = 0): { x: number; y: number } {
  const { scale } = pictureOf(place);
  return { x: x * scale, y: (z * TILT.down - (floorHeight(place, x) + up) * TILT.up) * scale };
}

/** Whoever is closer to the camera is in front. Everything here stays under the thumbstick, which is at 1000. */
export const depthAt = (z: number): number => 100 + z;

// ---- Frames ----

const TURNS = 24;
const STEPS = 8;
const FULL_TURN = Math.PI * 2;

export const pictureOfRole = (role: Role): string => texture(({ Guard: 'guard', Professor: 'teacher', Examiner: 'teacher', CCTV: 'cctv' } as const)[role]);

/** `walk` goes up while the person walks. Without it they stand still. */
export function personFrame(angle: number, walk?: number): number {
  const turn = ((Math.round((angle / FULL_TURN) * TURNS) % TURNS) + TURNS) % TURNS;
  if (walk === undefined) return turn;
  return turn + TURNS * (1 + (Math.floor((walk / FULL_TURN) * STEPS) % STEPS));
}

/** Only the player sits down. A bench faces the camera, and a chair faces the board. `halfway` is on the way down. */
export const sittingFrame = (isBench: boolean, halfway: boolean): number => TURNS * (1 + STEPS) + (isBench ? 0 : 2) + (halfway ? 0 : 1);

const SWING = 9;
/** `swing` goes from -1 to 1. */
export const itemFrame = (item: 'chit' | 'chai' | 'plane', swing: number): number =>
  SWING * { chit: 0, chai: 1, plane: 2 }[item] + Math.round(((swing + 1) / 2) * (SWING - 1));
