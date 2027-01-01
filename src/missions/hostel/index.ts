import type { MissionInfo } from '../../core/mission';
import { HostelScene } from './scene';

export const hostelMission: MissionInfo = {
  id: 'hostel',
  name: 'Maggi at 2 AM',
  status: 'playable',
  howToPlay:
    'Tiptoe with arrows, WASD or the thumbstick, and keep the noise down. Hold Space or the button to boil and to hide, and tap hungry mates or press 1 to 4.',
  demoStage: 2,
  card: {
    name: 'The Warden',
    line: 'Whose kettle is this?',
    image: 'assets/missions/hostel/card.svg',
  },
  titles: {
    masterchef: '2 AM Masterchef',
    confiscated: 'Kettle Confiscated',
    hungry: 'Slept Hungry',
  },
  scene: HostelScene,
};

export default hostelMission;
