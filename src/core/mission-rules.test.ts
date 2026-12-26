import { describe, expect, it, vi } from 'vitest';
import type { MissionInfo } from './mission';
import { MissionRun, readMissions } from './mission-rules';

const canteen: MissionInfo = {
  id: 'canteen',
  name: 'The Last Samosa',
  status: 'playable',
  howToPlay: 'Serve the queue, then grab the samosa.',
  demoStage: 3,
  card: { name: 'The Chai Oracle', line: 'Two minutes away.', image: 'assets/missions/canteen/card.png' },
  titles: { won: 'Samosa Supremacy', late: 'Bro Came Late' },
  scene: class {} as unknown as MissionInfo['scene'],
};

const folder = (name: string, info: unknown) => ({
  [`../missions/${name}/index.ts`]: { default: info },
});

describe('finding Missions', () => {
  it('finds every Mission folder', () => {
    const found = readMissions({
      ...folder('canteen', canteen),
      ...folder('hostel', {
        ...canteen,
        id: 'hostel',
        card: { ...canteen.card, image: 'assets/missions/hostel/card.png' },
      }),
    });
    expect(found.map((mission) => mission.id)).toEqual(['canteen', 'hostel']);
  });

  it.each([
    ['a missing default export', undefined, 'canteen: index.ts must "export default" its details'],
    ['an id that differs from the folder', { ...canteen, id: 'cantene' }, 'canteen: id must be "canteen"'],
    ['an empty name', { ...canteen, name: ' ' }, 'canteen: name is missing'],
    ['no instructions', { ...canteen, howToPlay: undefined }, 'canteen: howToPlay is missing'],
    ['an unknown status', { ...canteen, status: 'done' }, 'canteen: status must be "playable" or "teaser"'],
    ['a demo stage that does not exist', { ...canteen, demoStage: 4 }, 'canteen: demoStage must be 1, 2 or 3'],
    ['an incomplete card', { ...canteen, card: { name: 'x', line: 'y' } }, 'canteen: card.image is missing'],
    [
      "another Mission's card picture",
      { ...canteen, card: { ...canteen.card, image: 'assets/missions/sample/card.svg' } },
      'canteen: card.image must start with "assets/missions/canteen/"',
    ],
    ['no titles', { ...canteen, titles: {} }, 'canteen: titles needs at least one Title'],
    ['an empty title', { ...canteen, titles: { won: '' } }, 'canteen: titles.won is missing'],
    ['no scene', { ...canteen, scene: undefined }, 'canteen: scene must be your scene class'],
  ])('explains %s', (_problem, info, message) => {
    expect(() => readMissions(folder('canteen', info))).toThrow(message);
  });

  it('lists every problem at once', () => {
    const broken = { ...canteen, name: '', demoStage: 9 };
    expect(() => readMissions(folder('canteen', broken))).toThrow(/name is missing[\s\S]*demoStage/);
  });
});

describe('finishing a Mission', () => {
  const win = { outcome: 'win', score: 700, titleId: 'won', reason: 'You were fast.' } as const;

  it('hands over the result with the Title text', () => {
    const onFinish = vi.fn();
    new MissionRun(canteen, onFinish).finish(win);
    expect(onFinish).toHaveBeenCalledWith({
      outcome: 'win',
      score: 700,
      titleId: 'won',
      title: 'Samosa Supremacy',
      reason: 'You were fast.',
    });
  });

  it('counts only the first finish', () => {
    const onFinish = vi.fn();
    const run = new MissionRun(canteen, onFinish);
    run.finish(win);
    run.finish({ ...win, outcome: 'lose' });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0]?.[0].outcome).toBe('win');
  });

  it.each([
    [-50, 0],
    [0, 0],
    [499.6, 500],
    [1000, 1000],
    [4000, 1000],
    [Number.NaN, 0],
  ])('keeps a score of %s as %s', (given, shown) => {
    const onFinish = vi.fn();
    new MissionRun(canteen, onFinish).finish({ ...win, score: given });
    expect(onFinish.mock.calls[0]?.[0].score).toBe(shown);
  });

  it('still finishes, and reports the mistake, when the Title does not exist', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onFinish = vi.fn();
    new MissionRun(canteen, onFinish).finish({ ...win, titleId: 'typo' });
    expect(onFinish.mock.calls[0]?.[0].title).toBe('Untitled Student');
    expect(report).toHaveBeenCalledWith('canteen: finish() used the unknown titleId "typo"');
    report.mockRestore();
  });
});
