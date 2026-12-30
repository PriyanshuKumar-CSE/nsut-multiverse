import Phaser from 'phaser';

type Shape = OscillatorType | 'noise';

/** Every sound is made here from tones and noise, so there are no files. They go through Phaser, which can mute them. */
export class Sounds {
  readonly #context?: AudioContext;
  readonly #out?: AudioNode;
  readonly #noise?: AudioBuffer;

  constructor({ sound }: Phaser.Scene) {
    if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return;
    this.#context = sound.context;
    this.#out = sound.destination;
    this.#noise = sound.context.createBuffer(1, sound.context.sampleRate, sound.context.sampleRate);
    const samples = this.#noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  }

  spotted(): void {
    this.#play('triangle', 170, 830, 0.42, 0.1, { rise: 0.14 });
    this.#play('sine', 185, 891, 0.48, 0.075, { after: 0.018, rise: 0.15 });
    this.#play('noise', 410, 1300, 0.35, 0.05, { after: 0.03, rise: 0.12 });
  }
  /** `alarm` is from 0 to 1. */
  heartbeat(alarm: number): void {
    const volume = 0.12 + 0.12 * alarm;
    this.#play('sine', 117, 48, 0.195, volume);
    this.#play('sine', 95, 44, 0.2, volume * 0.78, { after: 0.143 });
  }
  step(isOnStairs: boolean): void {
    this.#play('sine', isOnStairs ? 222 : 148, 65, 0.098, 0.06);
    this.#play('noise', isOnStairs ? 1980 : 1020, 332, 0.12, 0.07);
  }
  plane(): void {
    this.#play('noise', 3400, 380, 0.62, 0.24, { rise: 0.13 });
  }
  paper(): void {
    this.#play('noise', 3800, 1200, 0.17, 0.2);
    this.#play('noise', 2400, 4600, 0.14, 0.14, { after: 0.095 });
    this.good();
  }
  seat(): void {
    this.#play('triangle', 260, 104, 0.32, 0.07);
    this.#play('noise', 646, 260, 0.29, 0.1, { after: 0.02 });
  }
  door(): void {
    this.#play('sine', 126, 55, 0.24, 0.17);
    this.#play('noise', 1450, 320, 0.24, 0.19);
  }
  good(): void {
    this.#play('triangle', 830, 930, 0.16, 0.08);
  }
  question(): void {
    this.#play('triangle', 172, 172, 0.26, 0.1);
  }
  bad(): void {
    this.#play('triangle', 143, 120, 0.33, 0.1);
  }

  #play(shape: Shape, from: number, to: number, seconds: number, volume: number, { after = 0, rise = 0.007 } = {}): void {
    const context = this.#context;
    if (!context || !this.#out || !this.#noise || context.state !== 'running') return;
    const start = context.currentTime + after;
    const loudness = context.createGain();
    let source: AudioScheduledSourceNode;
    let pitch: AudioParam;
    if (shape === 'noise') {
      const filter = new BiquadFilterNode(context, { type: 'bandpass', Q: 1.8 });
      source = new AudioBufferSourceNode(context, { buffer: this.#noise });
      source.connect(filter).connect(loudness);
      pitch = filter.frequency;
    } else {
      const tone = new OscillatorNode(context, { type: shape });
      tone.connect(loudness);
      source = tone;
      pitch = tone.frequency;
    }
    pitch.setValueAtTime(from, start);
    pitch.exponentialRampToValueAtTime(to, start + seconds);
    loudness.gain.setValueAtTime(0.0001, start);
    loudness.gain.exponentialRampToValueAtTime(volume, start + rise);
    loudness.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    loudness.connect(this.#out);
    source.start(start);
    source.stop(start + seconds + 0.01);
  }
}
