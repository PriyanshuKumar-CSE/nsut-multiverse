import type { MissionInfo } from '../../core/mission';
import { ApjScene } from './scene';

const apj: MissionInfo = {
  id: 'apj',
  name: 'Chit Happens',
  status: 'playable',
  howToPlay:
    'Steal four chits and catch the bus, without staying in the red cones. Walk with arrows, WASD or the thumbstick, and use the buttons or E, F, Space and M.',
  demoStage: 2,
  card: {
    name: 'The Lost Fresher',
    line: 'Bhaiya, APJ 7 kahan hai?',
    image: 'assets/missions/apj/card.svg',
  },
  titles: {
    won: 'Human Google Maps',
    caught: 'Caught in 4K',
    lost: 'Certified Lost Fresher',
  },
  scene: ApjScene,
};

export default apj;
