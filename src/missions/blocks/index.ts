import type { MissionInfo } from '../../core/mission';
import { BlocksScene } from './scene';

const blocks: MissionInfo = {
  id: 'blocks',
  name: 'Escape the Attendance Police',
  status: 'playable',
  howToPlay:
    'Sneak across three floors to the roof. Walk with arrows, WASD or the thumbstick. Press Space beside a class to hide, and C to duck.',
  demoStage: 3,
  card: {
    name: 'The Attendance Police',
    line: 'Proxy detected.',
    image: 'assets/missions/blocks/card.svg',
  },
  titles: {
    escaped: 'Attendance Fugitive',
    lostToBoss: 'Proxy Exposed',
    lostEarly: '74.9%',
  },
  scene: BlocksScene,
};

export default blocks;
