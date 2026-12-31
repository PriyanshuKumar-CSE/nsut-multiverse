import Phaser from 'phaser';

type Shape = OscillatorType | 'noise';
interface Note {
  readonly after?: number;
  /** How long it takes to get loud. */
  readonly rise?: number;
}

export type Mood = 'quiet' | 'sneaking' | 'fest' | 'haunted' | 'hiding' | 'chased';

/** Steps above A, for each eighth of a bar. */
interface Tune {
  readonly beat: number;
  readonly bass: readonly (number | undefined)[];
  readonly top: readonly (number | undefined)[];
  /** A dhol, if there is one: L is the deep side, H the sharp side. */
  readonly dhol?: string;
  /** Slides between notes, like somebody humming in an empty room. */
  readonly isEerie?: boolean;
}
const TUNES: Record<Exclude<Mood, 'quiet'>, Tune> = {
  sneaking: {
    beat: 0.235,
    bass: [0, , , 7, , , 3, , 0, , , 8, , 7, , 5],
    top: [, , 12, , 15, , , , , 12, , , 19, , 17, ,],
  },
  // A bhangra beat from the fest outside.
  fest: {
    beat: 0.142,
    bass: [0, , , , , , 3, , 5, , , , 3, , , ,],
    top: [12, , 15, , 17, , 15, , 12, , , , 10, , 12, ,],
    dhol: 'L-HH-HL-L-HHLH-H',
  },
  haunted: {
    beat: 0.42,
    bass: [0, , , , , , , , 1, , , , , , , ,],
    top: [24, , , , 25, , , , 18, , , , 23, , 22, ,],
    isEerie: true,
  },
  hiding: { beat: 0.34, bass: [0, , , , 1, , , ,], top: [, , , , , , 12, ,] },
  chased: {
    beat: 0.125,
    bass: [0, 0, 12, 0, 3, 0, 12, 0, 5, 5, 17, 5, 7, 7, 8, 7],
    top: [24, , , 27, , , 24, , 29, , 27, , 26, , 24, 23],
  },
};
const A = 110;
const pitchOf = (steps: number, octave = 1) => A * octave * 2 ** (steps / 12);

/** Every sound is made here from tones and noise, so there are no files. They go through Phaser, which can mute them. */
export class Sounds {
  readonly #context?: AudioContext;
  readonly #out?: AudioNode;
  readonly #noise?: AudioBuffer;
  #mood: Mood = 'quiet';
  #untilBeat = 0;
  #beat = 0;

  constructor({ sound }: Phaser.Scene) {
    if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return;
    this.#context = sound.context;
    this.#out = sound.destination;
    this.#noise = sound.context.createBuffer(1, sound.context.sampleRate, sound.context.sampleRate);
    const samples = this.#noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  }

  /** Plays the tune one beat at a time, so it stops when the Mission is paused. */
  playMusic(mood: Mood, seconds: number): void {
    if (mood !== this.#mood) {
      this.#mood = mood;
      this.#beat = 0;
      this.#untilBeat = 0;
    }
    if (mood === 'quiet') return;
    this.#untilBeat -= seconds;
    if (this.#untilBeat > 0) return;
    const { beat, bass, top, dhol, isEerie = false } = TUNES[mood];
    this.#untilBeat = Math.max(0, this.#untilBeat + beat);
    const low = bass[this.#beat % bass.length];
    const high = top[this.#beat % top.length];
    const isChased = mood === 'chased';
    if (isEerie) {
      if (low !== undefined) for (const wrong of [1, 1.013]) this.#play('sawtooth', (pitchOf(low) / 2) * wrong, (pitchOf(low) / 2) * wrong, 3.4, 0.03, { rise: 1.4 });
      if (high !== undefined) this.#play('sine', pitchOf(high, 2), pitchOf(high + 1, 2), 1.5, 0.03, { rise: 0.5 });
      this.#beat++;
      return;
    }
    const hit = dhol?.[this.#beat % dhol.length];
    if (hit === 'L') {
      this.#play('sine', 105, 52, 0.17, 0.15);
      this.#play('noise', 260, 130, 0.07, 0.07);
    }
    if (hit === 'H') this.#play('noise', 1500, 1150, 0.045, 0.05);
    if (low !== undefined) this.#play('triangle', pitchOf(low), pitchOf(low) * 0.99, isChased ? 0.13 : 0.26, isChased ? 0.12 : 0.085);
    if (high !== undefined) this.#play('triangle', pitchOf(high, 2), pitchOf(high, 2), 0.12, isChased ? 0.035 : 0.03);
    if (isChased) this.#play('noise', 6000, 5000, 0.03, this.#beat % 2 ? 0.035 : 0.015);
    else if (!dhol && this.#beat % 4 === 2) this.#play('noise', 4200, 3600, 0.03, 0.018);
    this.#beat++;
  }

  step(volume = 1): void {
    this.#play('sine', 150, 65, 0.09, 0.055 * volume);
    this.#play('noise', 950, 330, 0.09, 0.06 * volume);
  }
  /** Boots. `closeness` is from 0 to 1. */
  boot(closeness: number): void {
    this.#play('sine', 96, 44, 0.13, 0.2 * closeness);
    this.#play('noise', 420, 180, 0.1, 0.1 * closeness);
  }
  heartbeat(closeness: number): void {
    const volume = 0.07 + 0.15 * closeness;
    this.#play('sine', 112, 46, 0.19, volume);
    this.#play('sine', 92, 42, 0.2, volume * 0.75, { after: 0.15 });
  }
  /** A pea whistle: two blasts. */
  whistle(): void {
    for (const [after, seconds] of [[0, 0.13], [0.17, 0.42]] as const) {
      this.#play('square', 2350, 2480, seconds, 0.05, { after, rise: 0.01 });
      this.#play('sine', 2900, 2760, seconds, 0.07, { after, rise: 0.01 });
      this.#play('noise', 3000, 3200, seconds, 0.12, { after, rise: 0.01 });
    }
    this.#play('sine', 70, 38, 0.6, 0.3);
  }
  spotted(): void {
    this.#play('square', 740, 760, 0.08, 0.05);
    this.#play('square', 1110, 1130, 0.16, 0.05, { after: 0.085 });
  }
  door(): void {
    this.#play('sine', 130, 55, 0.2, 0.2);
    this.#play('noise', 1400, 320, 0.18, 0.18);
  }
  safe(): void {
    this.#play('triangle', pitchOf(12, 2), pitchOf(12, 2), 0.12, 0.07);
    this.#play('triangle', pitchOf(19, 2), pitchOf(19, 2), 0.2, 0.07, { after: 0.09 });
  }
  teacher(): void {
    for (const [after, pitch] of [[0, 190], [0.09, 240], [0.18, 170]] as const) this.#play('sawtooth', pitch, pitch * 0.8, 0.09, 0.07, { after });
  }
  caught(): void {
    for (const [after, steps] of [[0, 10], [0.2, 7], [0.4, 3], [0.6, 0]] as const) this.#play('triangle', pitchOf(steps, 2), pitchOf(steps, 2) * 0.94, 0.26, 0.13, { after });
    this.#play('noise', 700, 120, 0.4, 0.3);
  }
  good(): void {
    [0, 4, 7, 12].forEach((steps, index) => this.#play('triangle', pitchOf(steps + 3, 4), pitchOf(steps + 3, 4), 0.2, 0.08, { after: index * 0.075 }));
  }
  /** Running up a flight of stairs. */
  stairs(): void {
    for (let step = 0; step < 7; step++) {
      this.#play('noise', 700 + step * 160, 320, 0.08, 0.13, { after: step * 0.075 });
      this.#play('triangle', pitchOf([0, 3, 5, 7, 10, 12, 15][step]!, 2), pitchOf(0, 2), 0.09, 0.05, { after: step * 0.075 });
    }
  }
  duck(): void {
    this.#play('noise', 900, 300, 0.12, 0.08);
  }
  /** Something passed overhead. */
  whoosh(): void {
    this.#play('noise', 500, 1900, 0.28, 0.12, { rise: 0.12 });
    this.safe();
  }
  tangle(): void {
    for (let flap = 0; flap < 5; flap++) this.#play('noise', 700 + flap * 90, 260, 0.09, 0.2, { after: flap * 0.075 });
    this.#play('triangle', 320, 95, 0.42, 0.14);
    this.#play('square', 196, 185, 0.3, 0.04, { after: 0.3 });
  }
  boo(): void {
    for (const [from, to] of [[420, 1250], [640, 1580], [533, 1330]] as const) this.#play('sawtooth', from, to, 0.5, 0.09, { rise: 0.02 });
    this.#play('noise', 900, 3200, 0.55, 0.28, { rise: 0.02 });
    this.#play('sine', 68, 34, 0.8, 0.34);
  }
  /** `closeness` is from 0 to 1. */
  moan(closeness: number): void {
    this.#play('sine', 262, 196, 1.3, 0.07 * closeness, { rise: 0.45 });
    this.#play('triangle', 330, 233, 1.2, 0.03 * closeness, { rise: 0.5, after: 0.1 });
  }
  thunder(): void {
    this.#play('noise', 240, 60, 1.9, 0.5, { rise: 0.05 });
    this.#play('noise', 900, 120, 0.5, 0.2, { rise: 0.01 });
    this.#play('sine', 52, 30, 1.6, 0.25, { rise: 0.08 });
  }
  /** The last seconds before the bell. */
  tick(): void {
    this.#play('square', 1300, 1250, 0.035, 0.035);
  }

  #play(shape: Shape, from: number, to: number, seconds: number, volume: number, { after = 0, rise = 0.006 }: Note = {}): void {
    const context = this.#context;
    if (!context || !this.#out || !this.#noise || context.state !== 'running') return;
    const start = context.currentTime + after;
    const loudness = context.createGain();
    let source: AudioScheduledSourceNode;
    let pitch: AudioParam;
    if (shape === 'noise') {
      const filter = new BiquadFilterNode(context, { type: 'bandpass', Q: 1.6 });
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
    loudness.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + rise);
    loudness.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    loudness.connect(this.#out);
    source.start(start);
    source.stop(start + seconds + 0.02);
  }
}
