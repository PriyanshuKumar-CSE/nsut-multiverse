import type { MissionInfo } from '../../core/mission';
import { SocietyScene } from './scene';

const society: MissionInfo = {
  id: 'society',
  name: 'The Deadline Is Tomorrow',
  status: 'playable',
  demoStage: 3,
  howToPlay:
    'Whack the task moles by tapping or using arrows and Enter. Stay below 99 unread, close calls and clear 30 spam without hitting IMPORTANT.',
  card: { name: 'The Coordinator', line: 'Guys, small update.', image: 'assets/missions/society/card.svg' },
  titles: { left: 'Left the Group', overflow: '99+', seen: 'Seen at 3 AM' },
  scene: SocietyScene,
};
export default society;
