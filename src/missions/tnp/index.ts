import type { MissionInfo } from '../../core/mission';
import { TnpScene } from './scene';

const tnp: MissionInfo = {
  id: 'tnp',
  name: 'Survive the HR Interview',
  status: 'playable',
  howToPlay:
    'Get the job before you run out of Confidence. Pick answers with 1, 2, 3 or a tap. In the group discussion, press Space or tap to speak.',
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
