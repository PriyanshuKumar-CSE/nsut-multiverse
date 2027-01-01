// Everyone who works or waits in the office. Invented people and job titles only: nobody real goes here.

import type { Floor, Point } from './map';

export type Hair = 'short' | 'spiky' | 'long' | 'bun' | 'bald' | 'grey';
/** How someone is dressed. */
export interface Look {
  readonly top: string;
  readonly legs?: string;
  readonly skin: string;
  readonly hair: Hair;
  readonly hairColour?: string;
  readonly tie?: string;
  /** An open jacket over a white shirt. */
  readonly isSuit?: boolean;
  readonly dupatta?: string;
  readonly glasses?: string;
  readonly folder?: string;
}
export type Pose = 'front' | 'back' | 'sitting';

const SKIN = { light: '#e8b48c', warm: '#d99a6c', brown: '#c48455', deep: '#a8693f' } as const;

export const LOOKS = {
  hr: { top: '#12506b', isSuit: true, skin: SKIN.warm, hair: 'bun', hairColour: '#3a2030', glasses: '#ff5a7a' },
  coordinator: { top: '#8a5aa0', skin: SKIN.brown, hair: 'long', dupatta: '#ffcb40' },
  officer: { top: '#3d4a57', isSuit: true, tie: '#b23c22', skin: SKIN.light, hair: 'grey', glasses: '#2b1a10' },
  clerk: { top: '#d9a33c', skin: SKIN.brown, hair: 'bald', glasses: '#2b1a10' },
  chaiwala: { top: '#5f9d5c', skin: SKIN.deep, hair: 'short', dupatta: '#ff957a' },
  panelist: { top: '#5b3f6b', isSuit: true, tie: '#ffcb40', skin: SKIN.warm, hair: 'short' },
  staffBlue: { top: '#6ea4c4', skin: SKIN.brown, hair: 'short', tie: '#2d4a57' },
  staffPink: { top: '#d97f94', skin: SKIN.light, hair: 'bun' },
  staffGreen: { top: '#7ba883', skin: SKIN.deep, hair: 'grey', glasses: '#2b1a10' },
  nervous: { top: '#fdfdf8', legs: '#27343f', skin: SKIN.light, hair: 'spiky', tie: '#d93a4f', folder: '#4f97a0' },
  calm: { top: '#cfe4f2', legs: '#27343f', skin: SKIN.brown, hair: 'short', tie: '#12506b', folder: '#e8b84a' },
  ready: { top: '#2d3a48', legs: '#27343f', isSuit: true, skin: SKIN.warm, hair: 'long', folder: '#d9664a' },
  sleepy: { top: '#f4e3ec', legs: '#3a3240', skin: SKIN.deep, hair: 'bun', folder: '#7c6aa6' },
  shouter: { top: '#ff7a5a', skin: SKIN.brown, hair: 'spiky', tie: '#12506b' },
  basically: { top: '#30343f', isSuit: true, tie: '#7aeacd', skin: SKIN.warm, hair: 'short', hairColour: '#5a3a1e' },
  data: { top: '#8a5aa0', skin: SKIN.light, hair: 'long', glasses: '#2b1a10' },
  ceo: { top: '#12806f', isSuit: true, skin: SKIN.deep, hair: 'spiky' },
} as const satisfies Record<string, Look>;
export type LookId = keyof typeof LOOKS;

export interface Person extends Point {
  readonly floor: Floor;
  readonly look: LookId;
  readonly pose?: Pose;
  /** What they say when the player comes close. */
  readonly line?: string;
  /** Their place in `SPEAKERS`, for those in the group discussion. */
  readonly speaker?: number;
  /** They stand where the player could walk. */
  readonly isInTheWay?: boolean;
}

/** The four people in the group discussion, in the same order as `SPEAKERS`. */
const SPEAKER_LOOKS: readonly LookId[] = ['shouter', 'basically', 'data', 'ceo'];

export const PEOPLE: readonly Person[] = [
  // The queue for the interviews, in their best and only formals.
  { floor: 0, x: 1288, y: 1500, look: 'nervous', isInTheWay: true, line: 'Is my tie on the tie side?' },
  { floor: 0, x: 1288, y: 1550, look: 'ready', isInTheWay: true, line: 'I ironed the front only.' },
  { floor: 0, x: 1288, y: 1600, look: 'calm', isInTheWay: true, line: 'I am calm. I am calm. I am...' },
  { floor: 0, x: 1288, y: 1650, look: 'sleepy', isInTheWay: true, line: 'My strength is queues.' },
  { floor: 0, x: 1606, y: 871, look: 'calm', pose: 'sitting', line: 'They said "five minutes". On Monday.' },
  { floor: 0, x: 1854, y: 871, look: 'sleepy', pose: 'sitting' },
  { floor: 0, x: 1694, y: 1011, look: 'nervous', pose: 'sitting', line: 'What is my name again?' },
  { floor: 0, x: 2014, y: 1011, look: 'ready', pose: 'sitting' },
  // Behind the desks.
  { floor: 0, x: 700, y: 644, look: 'coordinator', line: 'Fill this form. Then the form for the form.' },
  { floor: 0, x: 700, y: 964, look: 'officer', line: 'Package? First tell me your attendance.' },
  { floor: 0, x: 625, y: 1246, look: 'panelist' }, { floor: 0, x: 625, y: 1349, look: 'calm', pose: 'back' },
  { floor: 0, x: 1515, y: 1246, look: 'staffBlue' }, { floor: 0, x: 1515, y: 1349, look: 'ready', pose: 'back' },
  { floor: 0, x: 1905, y: 1246, look: 'staffPink' },
  { floor: 0, x: 625, y: 1546, look: 'staffGreen' }, { floor: 0, x: 1515, y: 1546, look: 'panelist' },
  // The group discussion.
  ...SPEAKER_LOOKS.map((look, index): Person => ({ floor: 0, x: 1430 + index * 140, y: 264, look, speaker: index })),
  { floor: 0, x: 1800, y: 186, look: 'panelist' },

  { floor: 1, x: 1190, y: 312, look: 'clerk', line: 'Look here. No smiling. Too late.' },
  { floor: 1, x: 1660, y: 264, look: 'chaiwala', line: 'Chai brings back what HR takes. Till round 2.' },
  { floor: 1, x: 620, y: 184, look: 'staffBlue' }, { floor: 1, x: 620, y: 454, look: 'staffPink' }, { floor: 1, x: 620, y: 1044, look: 'staffGreen' },
  { floor: 1, x: 940, y: 214, look: 'panelist' }, { floor: 1, x: 940, y: 424, look: 'staffGreen', line: 'Lunch break. Since eleven.' },
  { floor: 1, x: 940, y: 884, look: 'staffPink', line: 'That is the other counter.' },
  { floor: 1, x: 1604, y: 1141, look: 'sleepy', pose: 'sitting' },
];
