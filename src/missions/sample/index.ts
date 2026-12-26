import type { MissionInfo } from '../../core/mission';
import { SampleScene } from './scene';

const sample: MissionInfo = {
  id: 'sample',
  name: 'Stay Awake (sample)',
  status: 'playable',
  howToPlay: 'The lecture is making you sleepy. Keep tapping, or pressing Space, to stay awake until the bell.',
  demoStage: 3,
  card: {
    name: 'The Backbencher',
    line: 'I was resting my eyes.',
    image: 'assets/missions/sample/card.svg',
  },
  titles: {
    won: 'Certified Listener',
    asleep: 'Professional Sleeper',
  },
  scene: SampleScene,
};

export default sample;
