import Phaser from 'phaser';
import { MissionRun, type FinishedMission } from './mission-rules';
import { showing } from './showing';

export type Stage = 1 | 2 | 3;

export interface MissionInfo {
  /** Same as your folder name. */
  id: string;
  name: string;
  /** The core lead sets this at the cut. */
  status: 'playable' | 'teaser';
  /** One or two short sentences, shown before the Mission starts. */
  howToPlay: string;
  /** The stage used in Demo Mode. */
  demoStage: Stage;
  card: { name: string; line: string; image: string };
  /** Title id -> text shown to the player. */
  titles: Record<string, string>;
  scene: new () => MissionScene;
}

export interface MissionResult {
  outcome: 'win' | 'lose';
  /** 0 to 1000. */
  score: number;
  /** A key from your titles. */
  titleId: string;
  /** Funny cause of victory or failure. */
  reason: string;
}

/** Extend this for your Mission's scene. See docs/MAKING_A_MISSION.md. */
export abstract class MissionScene extends Phaser.Scene {
  /** 1 normally, demoStage in Demo Mode. */
  protected startStage: Stage = 1;
  /** If true, finish after that one stage. */
  protected isDemo = false;

  #run?: MissionRun;

  /** Tells the core which sprite is the player. Has no effect until Potato Mode is built (#7). */
  protected setPlayer(_sprite: Phaser.GameObjects.Sprite): void {}

  /** Call as each stage begins. */
  protected stageStarted(stage: Stage): void {
    showing(this, { stage: String(stage) });
  }

  /** Call once, at the end. The core does the rest. */
  protected finish(result: MissionResult): void {
    this.#run?.finish(result);
  }

  /** For the core only: called before every start and retry. */
  prepareRun(mission: MissionInfo, isDemo = false): void {
    this.isDemo = isDemo;
    this.startStage = isDemo ? mission.demoStage : 1;
    this.#run = new MissionRun(mission, (result: FinishedMission) => {
      this.sound.stopAll(); // sound belongs to the whole game, so it would play on
      this.scene.start('result', { mission, result });
    });
  }
}
