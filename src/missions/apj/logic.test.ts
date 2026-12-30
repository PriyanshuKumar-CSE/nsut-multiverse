import { describe, expect, it } from 'vitest';
import { CROWD_SPOTS, Distances, MIDDLE, ROOMS, canStand, doorAt, doorstep, roomById, walk, type Point } from './building';
import {
  ENTRANCE,
  INTRO_MS,
  SEATED_MS,
  STAGE_MS,
  WRONG_DOOR_MS,
  newSearch,
  placesBeside,
  score,
  tick,
  titleFor,
  type Search,
} from './logic';

/** Always gives the same "random" numbers, so every test run is the same. */
function fixedRandom(seed: number): () => number {
  let value = seed * 7919 + 1;
  return () => {
    value = (value * 16_807) % 2_147_483_647;
    return value / 2_147_483_647;
  };
}
const SEEDS = Array.from({ length: 60 }, (_, index) => index + 1);
const start = (stage: 1 | 2 | 3 = 1, { oneStageOnly = false, seed = 1 } = {}) => newSearch(stage, oneStageOnly, fixedRandom(seed));
const searching = (search: Search) => tick(search, INTRO_MS);

const towards = (from: Point, to: Point): Point => {
  const [x, y] = [to.x - from.x, to.y - from.y];
  const distance = Math.hypot(x, y) || 1;
  return { x: x / distance, y: y / distance };
};

/** Walks straight to wherever the class is now, watching everything on the way. */
function play(search: Search, { stopWhen, watch }: { stopWhen?: (now: Search) => boolean; watch?: (before: Search, after: Search) => void } = {}): Search {
  for (let frames = 0; frames < 20_000; frames++) {
    if (search.status !== 'playing' || stopWhen?.(search)) return search;
    const next = tick(search, 16, towards(search.player, search.way.nextStep(search.player)));
    watch?.(search, next);
    search = next;
  }
  throw new Error('The game never ended');
}

/** Puts the player somewhere without walking. */
const putAt = (search: Search, player: Point): Search => ({ ...search, player });
const wrongRoom = (search: Search) => ROOMS.find((room) => room !== search.room && Math.abs(room.id - search.room.id) > 1)!;

describe('the building', () => {
  it('has 11 rooms with their own doors', () => {
    expect(ROOMS.map(({ id }) => id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const room of ROOMS) {
      expect(canStand(doorstep(room)), `the doorstep of APJ ${room.id}`).toBe(true);
      expect(doorAt(doorstep(room))).toBe(room);
    }
  });

  it('lets the player walk to every room from the entrance', () => {
    const reach = new Distances(ENTRANCE);
    for (const room of ROOMS) expect(reach.from(doorstep(room))).toBeLessThan(Infinity);
    expect(doorAt(ENTRANCE)).toBeUndefined();
  });

  it('lets a crowd really block the way', () => {
    const [topStairs, , , upperLeft, , upperRight] = CROWD_SPOTS;
    const cutOff = new Distances(ENTRANCE, [topStairs!, upperLeft!]);
    expect(cutOff.from(doorstep(roomById(1)))).toBeLessThan(Infinity);
    expect(cutOff.from(doorstep(roomById(10)))).toBe(Infinity);
    expect(new Distances(ENTRANCE, [topStairs!, upperRight!]).from(doorstep(roomById(10)))).toBe(Infinity);
  });
});

describe('walking', () => {
  const walkFor = (steps: number, from: Point, dx: number, dy: number) => {
    let at = from;
    for (let step = 0; step < steps; step++) at = walk(at, dx, dy, []);
    return at;
  };

  it('helps someone who turns into a corridor a little too early', () => {
    expect(walkFor(60, { x: 1968, y: 920 }, 3, 0).x).toBeGreaterThan(2050);
    expect(walkFor(60, { x: 1932, y: 1609 }, -3, 0).x).toBeLessThan(1800);
    expect(walkFor(60, { x: 1822, y: 1120 - 11 }, 0, 3).y).toBeGreaterThan(1200);
  });

  it('still stops at a wall', () => {
    expect(walkFor(60, { x: 1968, y: 760 }, 3, 0)).toEqual({ x: 1968, y: 760 });
    expect(walkFor(60, { x: 540, y: 300 }, 0, -3).y).toBeGreaterThan(245);
  });
});

describe('a whole game', () => {
  it.each(SEEDS)('can be won by walking straight there, with every room always in reach (game %i)', (seed) => {
    const changes: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    const won = play(start(1, { seed }), {
      watch: (before, after) => {
        if (after.stage !== before.stage) expect(after.room).not.toBe(before.room);
        if (after.room === before.room && after.stage === before.stage) return;

        // A new room is never the one the player is standing at, and never cut off.
        if (after.stage === before.stage) changes[after.stage]! += 1;
        expect(after.way.from(after.player)).toBeGreaterThan(500);
        const reach = new Distances(after.player, after.crowds);
        for (const room of ROOMS) expect(reach.from(doorstep(room)), `APJ ${room.id}`).toBeLessThan(Infinity);
      },
    });
    expect(won.status).toBe('won');
    expect(won.wrongDoors).toBe(0);
    expect(titleFor(won)).toBe('won');
    expect(changes).toEqual({ 1: 0, 2: 1, 3: 2 });
    expect(score(won)).toBeGreaterThan(400);
    expect(score(won)).toBeLessThanOrEqual(1000);
  });

  it('is lost by doing nothing', () => {
    const lost = tick(start(), 200_000);
    expect(lost.status).toBe('lost');
    expect(lost.lostTo).toBe('time');
    expect(titleFor(lost)).toBe('lost');
    expect(score(lost)).toBe(0);
  });

  it('ends after one stage in a demo', () => {
    const won = play(start(2, { oneStageOnly: true }));
    expect(won.status).toBe('won');
    expect(won.stage).toBe(2);
  });
});

describe('time', () => {
  it.each([1, 2, 3] as const)('runs out in stage %i after exactly its limit', (stage) => {
    // Without the lecturer, who may be sooner.
    const search = { ...searching(start(stage)), lecturer: undefined };
    const lastMoment = tick(search, STAGE_MS[stage] - 1);
    expect(lastMoment.status).toBe('playing');
    expect(lastMoment.timeLeft).toBe(1);
    expect(tick(lastMoment, 1).status).toBe('lost');
  });

  it('does not run during the introduction', () => {
    expect(tick(start(), INTRO_MS - 1).timeLeft).toBe(STAGE_MS[1]);
  });

  it.each([1, 2, 3] as const)('counts getting in at the very last moment of stage %i as getting in', (stage) => {
    const lastMoment = tick({ ...searching(start(stage, { oneStageOnly: true })), lecturer: undefined }, STAGE_MS[stage] - 1);
    expect(tick(putAt(lastMoment, doorstep(lastMoment.room)), 1).status).toBe('won');
  });
});

describe('a wrong door', () => {
  it('costs 5 seconds once, until the player leaves it', () => {
    const search = searching(start());
    const wrong = wrongRoom(search);
    const tried = tick(putAt(search, doorstep(wrong)), 40);
    expect(tried.timeLeft).toBe(STAGE_MS[1] - WRONG_DOOR_MS - 40);
    expect(tried.wrongDoors).toBe(1);
    expect(tried.message?.kind).toBe('wrong');

    const stillThere = tick(tried, 1000);
    expect(stillThere.wrongDoors).toBe(1);
    const back = tick(putAt(tick(putAt(stillThere, ENTRANCE), 40), doorstep(wrong)), 40);
    expect(back.wrongDoors).toBe(2);
  });

  it.each([1, 2] as const)('is not the door the player just used, however long they wait after stage %i', (stage) => {
    const seated = play(searching(start(stage)), { stopWhen: ({ phase }) => phase === 'seated' });
    const waiting = tick(seated, SEATED_MS + INTRO_MS + 1000);
    expect(waiting.stage).toBe(stage + 1);
    expect(waiting.timeLeft).toBeLessThan(STAGE_MS[seated.stage === 1 ? 2 : 3]);
    expect(waiting.timeLeft).toBeGreaterThan(STAGE_MS[seated.stage === 1 ? 2 : 3] - WRONG_DOOR_MS);
    expect(waiting.wrongDoors).toBe(0);
  });

  it('can use up exactly the last 5 seconds', () => {
    const at = (timeLeft: number) => {
      const search = { ...searching(start()), timeLeft };
      return tick(putAt(search, doorstep(wrongRoom(search))), 10).status;
    };
    expect(at(WRONG_DOOR_MS + 10)).toBe('lost');
    expect(at(WRONG_DOOR_MS + 11)).toBe('playing');
  });

  it('can use up the last of the time', () => {
    const search = tick(searching(start()), STAGE_MS[1] - WRONG_DOOR_MS + 10);
    const lost = tick(putAt(search, doorstep(wrongRoom(search))), 10);
    expect(lost.status).toBe('lost');
    expect(lost.timeLeft).toBe(0);
  });

  it('earns its own Title when it happens 3 times and the player loses', () => {
    const lost = tick(start(), 200_000);
    expect(titleFor({ ...lost, wrongDoors: 2 })).toBe('lost');
    expect(titleFor({ ...lost, wrongDoors: 3 })).toBe('wrongClass');
    expect(titleFor({ ...lost, status: 'won', wrongDoors: 3 })).toBe('won');
  });
});

describe('a room change', () => {
  it('comes halfway there, and says so', () => {
    const search = searching(start(2));
    const total = search.way.from(search.player);
    const changed = play(search, { stopWhen: ({ room }) => room !== search.room });
    expect(changed.message?.kind).toBe('changed');
    expect(search.way.from(changed.player)).toBeLessThanOrEqual(total / 2);
    expect(search.way.from(changed.player)).toBeGreaterThan(total / 2 - 60);
  });

  it('makes the old room a wrong door', () => {
    const search = searching(start(2));
    const changed = play(search, { stopWhen: ({ room }) => room !== search.room });
    expect(tick(putAt(changed, doorstep(search.room)), 10).wrongDoors).toBe(1);
  });
});

describe('crowds', () => {
  it('come in stages 2 and 3 only, and never on top of the player', () => {
    expect(start(1).crowds).toHaveLength(0);
    for (const seed of SEEDS) {
      for (const stage of [2, 3] as const) {
        const { crowds, player } = start(stage, { seed });
        expect(crowds).toHaveLength(2);
        expect(canStand(player, crowds)).toBe(true);
      }
    }
  });

  it('stop the player', () => {
    const search = searching(start(2));
    const [crowd] = search.crowds;
    expect(canStand(crowd!, search.crowds)).toBe(false);
  });
});

describe('stage 3', () => {
  it.each(SEEDS)('has one senior who always lies, and one who never does (game %i)', (seed) => {
    const isTrue = ({ room, seniors }: Search, who: 0 | 1) => {
      const { corridor, side } = seniors!.say[who];
      return corridor === room.corridor && side === (room.x < MIDDLE ? 'left' : 'right');
    };
    const search = searching(start(3, { seed }));
    const { liar } = search.seniors!;
    play(search, {
      watch: (_, after) => {
        expect(after.seniors!.liar).toBe(liar);
        expect(isTrue(after, liar)).toBe(false);
        expect(isTrue(after, liar === 0 ? 1 : 0)).toBe(true);
      },
    });
  });

  it('is lost if the lecturer gets in first, even with time left', () => {
    const search = searching(start(3));
    const almost = { ...search, lecturer: { ...doorstep(search.room), x: search.room.x + 60 } };
    const lost = tick(almost, 3000);
    expect(lost.lostTo).toBe('lecturer');
    expect(lost.timeLeft).toBeGreaterThan(0);
  });

  it('is won if both reach the door at the same moment', () => {
    const search = searching(start(3));
    const both = { ...putAt(search, doorstep(search.room)), lecturer: doorstep(search.room) };
    expect(tick(both, 10).status).toBe('won');
  });

  it('leaves room beside the player for both seniors', () => {
    for (const room of ROOMS) expect(placesBeside(doorstep(room), [])).toHaveLength(2);
    for (const seed of SEEDS) {
      const { player, crowds } = start(3, { seed });
      expect(placesBeside(player, crowds)).toHaveLength(2);
    }
  });
});

describe('the score', () => {
  const won = (timeLeft: number, bonus: number) => {
    const search = { ...searching(start(3)), timeLeft, bonus };
    return score(tick(putAt(search, doorstep(search.room)), 1));
  };

  it('is 400 for winning, plus up to 200 for the time left in each stage', () => {
    expect(won(0.001, 0)).toBe(400);
    expect(won(STAGE_MS[3] / 2, 0)).toBe(500);
    expect(won(STAGE_MS[3], 400)).toBe(1000);
  });

  it('never leaves 0 to 1000', () => {
    expect(won(STAGE_MS[3], 9000)).toBe(1000);
    expect(score({ ...start(), bonus: -50 })).toBe(0);
  });
});
