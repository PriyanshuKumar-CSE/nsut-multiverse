import type Phaser from 'phaser';
import type { Stage } from './mission';
import { addCornerPotato, drawAsPotato } from './potato';
import type { RandomEventData } from './random-event-scene';
import { POTATO_MS, isDue, type Interruption, type PlannedEvent } from './random-events';
import { SCREEN } from './screen';
import { showing } from './showing';
import { addCentredText } from './text';

const EVENT_SCENE = 'random-event';
const NOTICE_MS = 2000;

/** Runs the Random Event planned for one attempt at a Mission. */
export class RandomEventRunner {
  #playedMs = 0;
  #stage?: Stage;
  #player?: Phaser.GameObjects.Sprite;
  #isInterrupted = false;
  #potato?: { startedAt: number; remove: () => void };

  constructor(
    private readonly mission: Phaser.Scene,
    private planned: PlannedEvent | undefined,
  ) {}

  setPlayer(sprite: Phaser.GameObjects.Sprite): void {
    this.#player = sprite;
    if (!this.#potato) return;
    this.#potato.remove();
    this.#potato.remove = drawAsPotato(sprite);
  }

  stageStarted(stage: Stage): void {
    if (this.#stage === undefined) {
      showing(this.mission, { event: '' });
      // Not a timer, because a Mission may clear or slow down its own timers.
      this.mission.events.on('postupdate', this.#tick);
      this.mission.events.once('shutdown', () => this.stop());
    }
    this.#stage = stage;
    if (stage === 3) this.#endPotato();
  }

  /** The Mission is over, so nothing more may happen. */
  stop(): void {
    this.planned = undefined;
    this.mission.events.off('postupdate', this.#tick);
    this.#endPotato();
    if (this.#isInterrupted) this.mission.scene.stop(EVENT_SCENE);
    this.#isInterrupted = false;
  }

  /** Runs after each frame of play, but not while the Mission is paused. */
  readonly #tick = (_time: number, delta: number): void => {
    this.#playedMs += delta;
    if (this.#potato && this.#playedMs >= this.#potato.startedAt + POTATO_MS) this.#endPotato();

    if (!this.planned || !this.#stage || !isDue(this.planned, this.#playedMs, this.#stage)) return;
    const { event } = this.planned;
    this.planned = undefined;
    if (event === 'potato') this.#startPotato();
    else this.#interrupt(event);
  };

  #startPotato(): void {
    const remove = this.#player?.active ? drawAsPotato(this.#player) : addCornerPotato(this.mission);
    this.#potato = { startedAt: this.#playedMs, remove };
    const notice = addCentredText(this.mission, SCREEN.height / 2, 'POTATO MODE!', 56, '#ffd84d')
      .setStroke('#160c2e', 10)
      .setScrollFactor(0)
      .setDepth(1000);
    this.mission.tweens.add({
      targets: notice,
      alpha: 0,
      delay: NOTICE_MS / 2,
      duration: NOTICE_MS / 2,
      onComplete: () => notice.destroy(),
    });
    showing(this.mission, { event: 'potato' });
  }

  #endPotato(): void {
    if (!this.#potato) return;
    this.#potato.remove();
    this.#potato = undefined;
    showing(this.mission, { event: '' });
  }

  #interrupt(event: Interruption): void {
    this.#isInterrupted = true;
    letGo(this.mission);
    if (!this.#isInterrupted) return; // letting go finished the Mission

    const sounds = this.mission.sound.getAllPlaying();
    for (const sound of sounds) sound.pause();
    this.mission.scene.pause();

    const data: RandomEventData = {
      event,
      onClose: () => {
        this.#isInterrupted = false;
        for (const sound of sounds) sound.resume();
        this.mission.scene.resume();
      },
    };
    this.mission.scene.launch(EVENT_SCENE, data);
    this.mission.scene.bringToTop(EVENT_SCENE);
  }
}

/** A paused Mission never hears a finger or key lift, so tell it now or it may stay stuck. */
function letGo({ input }: Phaser.Scene): void {
  for (const pointer of input.manager.pointers) if (pointer.isDown) input.emit('pointerup', pointer, []);
  for (const key of input.keyboard?.keys ?? []) if (key?.isDown) key.reset().emit('up', key);
}
