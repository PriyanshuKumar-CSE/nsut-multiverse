import type Phaser from 'phaser';
import { isDemo } from './game-storage';
import { saveScore } from './leaderboard';
import type { MissionInfo, MissionScene } from './mission';
import { readMissions, type FinishedMission } from './mission-rules';
import { playerProgress } from './player-progress';
import { planFromLink } from './random-events';
import { showing } from './showing';

/** Every Mission, found by its folder. There is no list to edit. */
export const missions: readonly MissionInfo[] = readMissions(
  import.meta.glob('../missions/*/index.ts', { eager: true }),
);

const sceneKey = (mission: MissionInfo) => `mission:${mission.id}`;

export function addMissionScenes(game: Phaser.Game): void {
  for (const mission of missions) {
    const scene = new mission.scene();
    // Replaces any key a Mission chose itself, so names can't clash or go missing.
    scene.sys.settings.key = sceneKey(mission);
    game.scene.add(sceneKey(mission), scene);
  }
}

/** Leaves the current scene and plays a Mission from the beginning. */
export function playMission(from: Phaser.Scene, mission: MissionInfo): void {
  const scene = from.scene.get<MissionScene>(sceneKey(mission));
  const onFinish = (result: FinishedMission) => {
    scene.sound.stopAll(); // sound belongs to the whole game, so it would play on
    const earned = playerProgress.record(mission.id, result);
    void saveScore(); // the result screen doesn't wait for the internet
    scene.scene.start('result', { mission, result, earned });
  };
  // In a demo, the presenter chooses the Random Events.
  const planned = isDemo ? undefined : planFromLink(window.location.search, Math.random);
  scene.prepareRun(mission, onFinish, planned, isDemo);
  showing(from, { scene: sceneKey(mission), stage: '', outcome: '' });
  from.scene.start(sceneKey(mission));
}
