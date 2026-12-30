import type { MissionInfo } from '../../core/mission';
import { GroundScene } from './scene';

const ground: MissionInfo = {
  id: 'ground',
  name: 'Match Day',
  status: 'playable',
  howToPlay:
    'Win at cricket, football and running. Use the arrows or A and D, Space, and Up for a power shot, or tap a side, swipe up and hold the buttons.',
  demoStage: 1,
  card: {
    name: 'The Pitch Dog',
    line: 'Fielder of the Year, four years running.',
    image: 'assets/missions/ground/card.svg',
  },
  titles: {
    won: 'Ground Ka Raja',
    dog: 'Lost to a Dog',
    lost: 'It Was a No Ball',
  },
  scene: GroundScene,
};

export default ground;
