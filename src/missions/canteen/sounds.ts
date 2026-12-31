import Phaser from 'phaser';

/** Each sound is a few notes: its pitch, where the pitch goes, when it starts and how long it lasts. */
type Note = readonly [pitch: number, to: number, at: number, seconds: number];
const SOUNDS = {
  tap: [[420, 380, 0, 0.07]],
  add: [[520, 640, 0, 0.09]],
  ready: [[1180, 1180, 0, 0.12], [1480, 1480, 0.1, 0.2]],
  good: [[660, 660, 0, 0.1], [880, 880, 0.09, 0.18]],
  bad: [[190, 90, 0, 0.28]],
  left: [[330, 220, 0, 0.18], [230, 150, 0.16, 0.26]],
  stage: [[523, 523, 0, 0.12], [659, 659, 0.11, 0.12], [784, 784, 0.22, 0.24]],
} satisfies Record<string, readonly Note[]>;

/** Short tones, made here, so there are no files. They go through Phaser, which can mute them. */
export class Sounds {
  readonly #context?: AudioContext;
  readonly #out?: AudioNode;

  constructor({ sound }: Phaser.Scene) {
    if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return;
    this.#context = sound.context;
    this.#out = sound.destination;
  }

  play(name: keyof typeof SOUNDS): void {
    const context = this.#context;
    if (!context || !this.#out || context.state !== 'running') return;
    for (const [pitch, to, at, seconds] of SOUNDS[name]) {
      const start = context.currentTime + at;
      const tone = new OscillatorNode(context, { frequency: pitch, type: 'triangle' });
      const loudness = new GainNode(context, { gain: 0.17 });
      tone.frequency.setValueAtTime(pitch, start);
      tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
      loudness.gain.setValueAtTime(0.17, start);
      loudness.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      tone.connect(loudness).connect(this.#out);
      tone.start(start);
      tone.stop(start + seconds);
    }
  }
}
