import type { MissionInfo } from '../../core/mission';
import { ApjScene } from './scene';

const apj: MissionInfo = {
  id: 'apj',
  name: 'Which APJ?',
  status: 'playable',
  howToPlay:
    'It is 8:59 and your class keeps moving. Walk to the right door with arrow keys, WASD or the thumbstick. Press M or Map to see the map.',
  demoStage: 2,
  card: {
    name: 'The Lost Fresher',
    line: 'Bhaiya, APJ 7 kahan hai?',
    image: 'assets/missions/apj/card.svg',
  },
  titles: {
    won: 'Human Google Maps',
    wrongClass: 'Attended the Wrong Class',
    lost: 'Certified Lost Fresher',
  },
  scene: ApjScene,
};

export default apj;
