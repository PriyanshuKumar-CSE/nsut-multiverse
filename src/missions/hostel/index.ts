import type { MissionInfo } from '../../core/mission';
import { HostelScene } from './scene';

export const hostelMission: MissionInfo = {
  id: 'hostel',
  name: 'Maggi at 2 AM',
  status: 'playable',
  howToPlay:
    'Sneak past creaky boards for supplies, boil Maggi when footsteps fade, and feed hostel mates while hiding your kettle from the warden.',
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
