import { describe, expect, it } from 'vitest';
import { AVATARS, NICKNAME_LENGTH, PlayerStore, nicknameProblem, tidyNickname, type Player } from './player';

describe('Avatars', () => {
  it('are the six in the team plan', () => {
    expect(AVATARS.map(({ name }) => name)).toEqual([
      'Night Owl',
      'Procrastinator',
      'Coder',
      'Artist',
      'Athlete',
      'Social Butterfly',
    ]);
  });
});

describe('a nickname', () => {
  it('loses extra spaces', () => {
    expect(tidyNickname('  Samosa   King ')).toBe('Samosa King');
  });

  it.each(['Al', 'Samosa King', 'x_Coder-07.x', 'a'.repeat(NICKNAME_LENGTH.longest)])('can be "%s"', (nickname) => {
    expect(nicknameProblem(nickname)).toBeUndefined();
  });

  it.each(['', 'A', 'a'.repeat(NICKNAME_LENGTH.longest + 1), '<b>hi</b>', 'hi 😀', '___', ' Samosa'])(
    'cannot be "%s"',
    (nickname) => {
      expect(nicknameProblem(nickname)).toBeTypeOf('string');
    },
  );

  it.each([
    'fuck',
    'FuuuCK you',
    'f.u.c.k',
    'fuck99',
    'sh1t',
    's h i t',
    'big ass',
    'b1tch',
    'xXmadarchodXx',
    'Bhenchod 2',
    'chutiya',
    'Randi',
    'f_u_c_k',
    'BigGandu',
    'bhosda',
    'chutiye',
    'bsdk',
    'dickhead',
  ])('is rejected for offensive words: "%s"', (nickname) => {
    expect(nicknameProblem(nickname)).toBe('Keep it clean. Pick another nickname.');
  });

  it.each([
    'Ishita',
    'Harshit',
    'Dikshit',
    'Nigam',
    'Poornima',
    'Chodhary',
    'Brandi',
    'Grape Juice',
    'Peacock',
    'Night Owl',
    'Classy',
    'Hits hit',
    'Who Reads',
    'Miss Lutfi',
    'Deepak Chutia',
    'As S',
    'Tejas S',
    'Fukuda',
  ])('is allowed when it only looks offensive: "%s"', (nickname) => {
    expect(nicknameProblem(nickname)).toBeUndefined();
  });
});

describe('saving the player', () => {
  const player: Player = { nickname: 'Samosa King', avatar: 'coder', branch: 'CSE' };
  const storageWith = (saved: string | null) => ({
    saved,
    getItem() {
      return this.saved;
    },
    setItem(_name: string, text: string) {
      this.saved = text;
    },
  });

  it('has nobody at first', () => {
    expect(new PlayerStore(storageWith(null)).read()).toBeUndefined();
  });

  it('is still there next time, and can be changed', () => {
    const storage = storageWith(null);
    new PlayerStore(storage).save(player);
    expect(new PlayerStore(storage).read()).toEqual(player);

    const changed: Player = { nickname: 'Chai King', avatar: 'artist' };
    new PlayerStore(storage).save(changed);
    expect(new PlayerStore(storage).read()).toEqual(changed);
  });

  it.each([
    ['cut off', '{"nickname":"Sam'],
    ['empty', 'null'],
    ['an unknown Avatar', '{"nickname":"Sam","avatar":"wizard"}'],
    ['an unknown branch', '{"nickname":"Sam","avatar":"coder","branch":"Hogwarts"}'],
    ['a nickname that is not allowed', '{"nickname":"fuck","avatar":"coder"}'],
    ['no nickname', '{"avatar":"coder"}'],
  ])('asks again when the save is damaged: %s', (_problem, saved) => {
    expect(new PlayerStore(storageWith(saved)).read()).toBeUndefined();
  });

  it('lasts until the page closes when the device refuses to save', () => {
    const refuse = () => {
      throw new Error('Storage is blocked');
    };
    const store = new PlayerStore({ getItem: refuse, setItem: refuse });
    store.save(player);
    expect(store.read()).toEqual(player);
  });
});
