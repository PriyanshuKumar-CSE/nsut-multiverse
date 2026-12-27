import { describe, expect, it } from 'vitest';
import type { FinishedMission } from './mission-rules';
import { NEW_PROGRESS, ProgressStore, formatAura, formatAuraChange, reward, type Progress } from './progress';

const win: FinishedMission = {
  outcome: 'win',
  score: 800,
  titleId: 'won',
  title: 'Samosa Supremacy',
  reason: 'Fast hands.',
};
const loss: FinishedMission = { ...win, outcome: 'lose', titleId: 'late', title: 'Bro Came Late' };

/** Plays several results in a row and returns the last reward. */
function playAll(...results: [string, FinishedMission][]) {
  let progress: Progress = NEW_PROGRESS;
  let last = reward(progress, 'canteen', win);
  for (const [mission, result] of results) {
    last = reward(progress, mission, result);
    progress = last.progress;
  }
  return last;
}

describe('Aura', () => {
  it('goes up by 500 for a first win', () => {
    expect(playAll(['canteen', win])).toMatchObject({ auraChange: 500, progress: { aura: 500 } });
  });

  it('goes up by 100 for winning again', () => {
    expect(playAll(['canteen', win], ['canteen', win])).toMatchObject({
      auraChange: 100,
      progress: { aura: 600 },
    });
  });

  it('goes up by 500 for the first win of each Mission', () => {
    expect(playAll(['canteen', win], ['hostel', win]).progress.aura).toBe(1000);
  });

  it('goes down by 300 for a loss, even below zero', () => {
    expect(playAll(['canteen', loss], ['canteen', loss])).toMatchObject({
      auraChange: -300,
      progress: { aura: -600 },
    });
  });

  it('still gives the full first win after losing', () => {
    expect(playAll(['canteen', loss], ['canteen', win]).progress.aura).toBe(200);
  });

  it.each([
    [500, '+500'],
    [0, '0'],
    [-300, '−300'],
  ])('shows a change of %s as %s', (change, shown) => {
    expect(formatAuraChange(change)).toBe(shown);
  });

  it.each([
    [500, '500'],
    [0, '0'],
    [-700, '−700'],
  ])('shows a total of %s as %s', (total, shown) => {
    expect(formatAura(total)).toBe(shown);
  });
});

describe('Character Cards', () => {
  it('are unlocked by the first win only', () => {
    expect(playAll(['canteen', win])).toMatchObject({ isNewCard: true, progress: { won: ['canteen'] } });
    expect(playAll(['canteen', win], ['canteen', win])).toMatchObject({
      isNewCard: false,
      progress: { won: ['canteen'] },
    });
  });

  it('are not unlocked by a loss', () => {
    expect(playAll(['canteen', loss])).toMatchObject({ isNewCard: false, progress: { won: [] } });
  });
});

describe('Titles', () => {
  it('are unlocked by wins and losses, once each', () => {
    const { progress, isNewTitle } = playAll(['canteen', loss], ['canteen', win], ['canteen', loss]);
    expect(isNewTitle).toBe(false);
    expect(progress.titles).toEqual({ canteen: ['late', 'won'] });
  });

  it('with the same id in two Missions are different Titles', () => {
    const { progress, isNewTitle } = playAll(['canteen', win], ['hostel', win]);
    expect(isNewTitle).toBe(true);
    expect(progress.titles).toEqual({ canteen: ['won'], hostel: ['won'] });
  });

  it('that do not exist are not saved', () => {
    const { progress, isNewTitle } = playAll(['canteen', { ...win, titleId: undefined }]);
    expect(isNewTitle).toBe(false);
    expect(progress.titles).toEqual({});
  });
});

describe('saving', () => {
  function fakeStorage(saved: string | null = null) {
    return {
      saved,
      getItem() {
        return this.saved;
      },
      setItem(_key: string, text: string) {
        this.saved = text;
      },
    };
  }

  it('starts from nothing', () => {
    expect(new ProgressStore(fakeStorage()).read()).toEqual(NEW_PROGRESS);
  });

  it('is still there next time', () => {
    const storage = fakeStorage();
    new ProgressStore(storage).record('canteen', win);
    new ProgressStore(storage).record('canteen', loss);
    expect(new ProgressStore(storage).read()).toEqual({
      aura: 200,
      won: ['canteen'],
      titles: { canteen: ['won', 'late'] },
    });
  });

  it('adds the Aura from a Random Event and keeps everything else', () => {
    const storage = fakeStorage();
    new ProgressStore(storage).record('canteen', win);
    expect(new ProgressStore(storage).addAura(-100)).toBe(400);
    expect(new ProgressStore(storage).read()).toEqual({ aura: 400, won: ['canteen'], titles: { canteen: ['won'] } });
  });

  it.each([
    ['cut off', '{"aura":500,"won":['],
    ['not an object', '7'],
    ['empty', 'null'],
    ['missing a part', '{"aura":500,"won":[]}'],
    ['wrong Aura', '{"aura":"lots","won":[],"titles":{}}'],
    ['impossible Aura', '{"aura":1e999,"won":[],"titles":{}}'],
    ['wrong wins', '{"aura":0,"won":[1],"titles":{}}'],
    ['wrong Titles', '{"aura":0,"won":[],"titles":{"canteen":"won"}}'],
    ['Titles in a list', '{"aura":0,"won":[],"titles":[]}'],
  ])('starts fresh when the save is damaged: %s', (_problem, saved) => {
    const store = new ProgressStore(fakeStorage(saved));
    expect(store.read()).toEqual(NEW_PROGRESS);
    expect(store.record('canteen', win).progress.aura).toBe(500);
  });

  it('keeps new progress when the device is full, and saves it once there is room', () => {
    const storage = fakeStorage('{"aura":100,"won":[],"titles":{}}');
    let full = true;
    const save = storage.setItem.bind(storage);
    storage.setItem = (key, text) => {
      if (full) throw new Error('Storage is full');
      save(key, text);
    };
    const store = new ProgressStore(storage);

    store.record('canteen', win);
    expect(store.read()).toMatchObject({ aura: 600, won: ['canteen'] });

    full = false;
    store.record('canteen', win);
    expect(new ProgressStore(storage).read()).toMatchObject({ aura: 700, won: ['canteen'] });
  });

  it('lasts until the page closes when the device refuses to save', () => {
    const refuse = () => {
      throw new Error('Storage is blocked');
    };
    const store = new ProgressStore({ getItem: refuse, setItem: refuse });
    store.record('canteen', win);
    expect(store.read().aura).toBe(500);
  });
});
