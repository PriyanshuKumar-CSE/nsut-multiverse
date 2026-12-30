import Phaser from 'phaser';

type Sound = 'hit' | 'miss' | 'dive' | 'stall';
const PITCHES: Record<Sound, number> = { hit: 690, miss: 160, dive: 290, stall: 112 };
const SECONDS = 0.2;

/** Short falling tones, made here, so there are no files. They go through Phaser, which can mute them. */
export class Sounds {
  readonly #context?: AudioContext;
  readonly #out?: AudioNode;

  constructor({ sound }: Phaser.Scene) {
    if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return;
    this.#context = sound.context;
    this.#out = sound.destination;
  }

  play(sound: Sound): void {
    this.#tone(PITCHES[sound]);
  }

  /** Climbs with each coin in a row, up to the fifth. */
  coin(streak: number): void {
    this.#tone(690 + (streak % 5) * 93);
  }

  #tone(pitch: number): void {
    const context = this.#context;
    if (!context || !this.#out || context.state !== 'running') return;
    const now = context.currentTime;
    const tone = new OscillatorNode(context, { frequency: pitch });
    const loudness = new GainNode(context, { gain: 0.17 });
    tone.frequency.exponentialRampToValueAtTime(pitch * 0.45, now + SECONDS);
    loudness.gain.exponentialRampToValueAtTime(0.001, now + SECONDS + 0.02);
    tone.connect(loudness).connect(this.#out);
    tone.start(now);
    tone.stop(now + SECONDS + 0.02);
  }
}
