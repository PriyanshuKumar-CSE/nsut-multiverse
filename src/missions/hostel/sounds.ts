import Phaser from 'phaser';

// Short effects made in code, played through Phaser's sound system so muting still works
export function makeSounds(scene: Phaser.Scene) {
  const tone = (f: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, delay = 0, to = f) => {
    const manager = scene.sound;
    if (!(manager instanceof Phaser.Sound.WebAudioSoundManager)) return;
    const c = manager.context, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(manager.destination);
    o.start(t);
    o.stop(t + dur);
  };
  const notes = (list: number[], gap: number, type: OscillatorType) =>
    list.forEach((f, i) => tone(f, gap * 2, type, 0.15, i * gap));
  return {
    creak: () => { tone(180, 0.35, 'sawtooth', 0.18, 0, 520); tone(470, 0.25, 'sawtooth', 0.1, 0.2, 140); },
    pickup: () => notes([660, 880, 1320], 0.07, 'square'),
    bubble: () => { const f = 180 + Math.random() * 300; tone(f, 0.09, 'sine', 0.25, 0, f * 2.2); },
    whistle: () => tone(1800, 0.2, 'triangle', 0.15, 0, 2300),
    warn: () => notes([880, 660, 880], 0.12, 'square'),
    steps: () => [0, 0.4, 0.8, 1.2].forEach((d) => tone(110, 0.15, 'sine', 0.5, d, 45)),
    door: () => { tone(90, 0.8, 'sawtooth', 0.2, 0, 320); tone(70, 0.3, 'square', 0.3, 0.7, 35); },
    yum: () => notes([300, 450, 300, 600], 0.06, 'triangle'),
    shout: () => tone(520, 0.5, 'sawtooth', 0.25, 0, 260),
    hide: () => tone(200, 0.12, 'square', 0.2, 0, 80),
    level: () => notes([523, 659, 784, 1047], 0.1, 'square'),
  };
}
