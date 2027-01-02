import type { MissionInfo } from '../../core/mission';
import { HostelScene } from './scene';

const hostel: MissionInfo = {
  id: 'hostel',
  name: 'Hostel: Maggi at 2 AM',
  status: 'playable',
  howToPlay: 'Collect, boil and share Maggi quietly. Move with arrows or the stick. Hold Space or the button to boil or hide.',
  demoStage: 2,
  card: { name: 'The Warden', line: 'Whose kettle is this?', image: 'assets/missions/hostel/card.svg' },
  titles: { win: '2 AM Masterchef', caught: 'Kettle Confiscated', hungry: 'Slept Hungry' },
  scene: HostelScene,
};

export default hostel;
