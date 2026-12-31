import type { MissionInfo } from '../../core/mission';
import { TITLES } from './logic';
import { CanteenScene } from './scene';

export const canteenMission: MissionInfo = {
  id: 'canteen',
  name: 'The Last Samosa',
  status: 'playable',
  howToPlay:
    'Tap a customer, cook what they want, then serve it before they leave. At the end, hit the green zone to win the last samosa.',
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
