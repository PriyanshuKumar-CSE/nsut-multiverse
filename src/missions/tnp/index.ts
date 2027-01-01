import type { MissionInfo } from '../../core/mission';
import { TnpScene } from './scene';

const tnp: MissionInfo = {
  id: 'tnp',
  name: 'Placement Day',
  status: 'playable',
  howToPlay:
    'Walk with arrows, WASD or the thumbstick, and be at each round before your name is called. Space or the button to act, and 1, 2, 3 or a tap to answer.',
  demoStage: 3,
  card: {
    name: 'The HR',
    line: 'Where do you see yourself in five minutes?',
    image: 'assets/missions/tnp/card.svg',
  },
  titles: {
    placed: 'Placed at Last',
    lostToHr: "We'll Get Back to You",
    lostEarly: 'Skilled in MS Word',
  },
  scene: TnpScene,
};

export default tnp;
