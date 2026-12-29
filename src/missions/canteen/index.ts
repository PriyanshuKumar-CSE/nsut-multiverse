import type { MissionInfo } from '../../core/mission';
import { TITLES } from './logic';
import { CanteenScene } from './scene';

export const canteenMission: MissionInfo = {
  id: 'canteen',
  name: 'The Last Samosa',
  status: 'playable',
  howToPlay:
    'Pick a ticket (1–3), make or grab items (Q/W/E/R/A/S/D), then press Space to serve before the lunch rush explodes.',
  demoStage: 3,
  card: {
    name: 'The Chai Oracle',
    line: 'Your future is... two minutes away.',
    image: 'assets/missions/canteen/card.svg',
  },
  titles: TITLES,
  scene: CanteenScene,
};

export default canteenMission;
