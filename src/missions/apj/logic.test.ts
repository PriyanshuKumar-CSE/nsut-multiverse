import { describe, expect, it } from 'vitest';
import {
  BUS_STOP, DOORS, ENTRANCE, NEAR_VIVA, ROOMS, STAIRCASES, canStand, doorOf, heightAt, justInside, nextCorner, roomById, seatNear, wayOutOf,
  type Place, type Spot,
} from './building';
import {
  CHAI_TIME, DEMO_TIME_LIMIT, EXCUSE_TIME, LIVES, STAGE_CHITS, TIME_LIMIT, act, actionHere, answer, itemHere, newHeist,
  nextChit, score, sitOrStand, throwPlane, tick, titleFor, watchersNow, type Heist,
} from './logic';
import { canSee, isBlackout, type Watcher } from './watchers';

const FRAME = 0.02;
/** Always the same "random" numbers, so every test run is the same. */
const start = (stage: 1 | 2 | 3 = 1, isDemo = false) => newHeist(stage, isDemo, () => 0.4);
const putAt = (heist: Heist, { x, z }: Spot, place: Place = heist.place): Heist => ({ ...heist, x, z, place });
/** In the middle of a class with nothing to hide behind. */
const inClass = (props: Partial<Heist> = {}): Heist => ({ ...start(), place: 1, x: 0, z: 4, safeFor: 0, ...props });
const CHAI_ROOMS = ROOMS.filter(({ chit }) => !chit).map(({ id }) => id);
const lettersOf = ({ chits }: Heist) => chits.map((room) => roomById(room).chit?.letter).join('');

function wait(heist: Heist, seconds: number): Heist {
  for (let frame = 0; frame < Math.round(seconds / FRAME); frame++) heist = tick(heist, FRAME);
  return heist;
}

/** Every spot, half a step apart, that someone can walk to. */
function reachable(from: Spot, place: Place): Set<string> {
  const seen = new Set<string>();
  const queue = [{ x: Math.round(from.x * 2) / 2, z: Math.round(from.z * 2) / 2 }];
  for (const at of queue) {
    const name = `${at.x},${at.z}`;
    if (seen.has(name) || !canStand(at, place)) continue;
    seen.add(name);
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const) queue.push({ x: at.x + dx, z: at.z + dz });
  }
  return seen;
}
const near = (spots: Set<string>, to: Spot, reach: number) =>
  [...spots].some((name) => {
    const [x = 0, z = 0] = name.split(',').map(Number);
    return Math.hypot(x - to.x, z - to.z) < reach;
  });

/** Walks to each corner in turn, and throws a plane when someone sees it. */
function go(heist: Heist, ...corners: [x: number, z: number][]): Heist {
  for (const [x, z] of corners) {
    for (let frame = 0; Math.hypot(x - heist.x, z - heist.z) > 0.09; frame++) {
      if (frame > 900 || heist.status !== 'playing') throw new Error(`Stopped at ${heist.x}, ${heist.z} on the way to ${x}, ${z}: ${heist.reason}`);
      if (heist.excuse) heist = answer(heist, heist.excuse.good);
      if (heist.alarm > 0.2) heist = throwPlane(heist);
      const way = (from: number, to: number) => (Math.abs(to - from) > 0.06 ? Math.sign(to - from) : 0);
      heist = tick(heist, FRAME, { x: way(heist.x, x), z: way(heist.z, z) });
    }
  }
  return heist;
}

/** From the door to the chit along the side of the room, and out again. */
function takeFrom(heist: Heist, room: number): Heist {
  heist = act(heist);
  expect(heist.place).toBe(room);
  const { x, z } = roomById(room).item;
  const front = room === 11 ? 8.8 : 6;
  const side = Math.sign(x) * 8;
  heist = act(go(heist, [0, front], [side, front], [side, z], [room === 11 ? 10.6 : side, z]));
  expect(heist.chits).toContain(room);
  heist = act(go(heist, [side, z], [side, front], [0, front]));
  expect(heist.place).toBeUndefined();
  return heist;
}

describe('the building', () => {
  it('lets the player walk to all 11 doors and the bus stop', () => {
    const corridor = reachable(ENTRANCE, undefined);
    expect(DOORS.map(({ room }) => room).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const door of DOORS) expect(near(corridor, door, 0.6), `the door of APJ ${door.room}`).toBe(true);
    expect(near(corridor, BUS_STOP, 0.6)).toBe(true);
    expect(corridor.has(`${NEAR_VIVA.x},${NEAR_VIVA.z}`)).toBe(true);
  });

  it.each(ROOMS.map(({ id }) => id))('lets the player reach the chit or chai in APJ %i, and get out again', (id) => {
    const floor = reachable({ ...justInside(id), z: Math.floor(justInside(id).z) }, id);
    expect(near(floor, roomById(id).item, 1)).toBe(true);
    expect(near(floor, wayOutOf(id), 1.5)).toBe(true);
    expect(canStand(justInside(id), id)).toBe(true);
  });

  it('has five staircases, each joining two rooms and open from end to end', () => {
    expect(STAIRCASES).toHaveLength(5);
    expect([heightAt(-6), heightAt(6)]).toEqual([0, 3]);
    for (const { rooms, z } of STAIRCASES) {
      expect(rooms[0] + rooms[1]).toBe(11);
      for (let x = -6; x <= 6; x += 0.1) expect(canStand({ x, z }, undefined)).toBe(true);
    }
    expect(canStand({ x: 0, z: 0 }, undefined)).toBe(false);
  });

  it('shows a way from every door to every other door and the bus stop', () => {
    const outside = (room: number) => ({ x: doorOf(room).x, z: doorOf(room).z + (doorOf(room).isFront ? -1 : 1) });
    for (const { id: from } of ROOMS) {
      for (const to of [...ROOMS.map(({ id }) => doorOf(id)), BUS_STOP]) {
        let heist = putAt(start(), outside(from));
        for (let frame = 0; Math.hypot(heist.x - to.x, heist.z - to.z) > 2; frame++) {
          if (frame > 3000) throw new Error(`Lost between APJ ${from} and ${to.x}, ${to.z}, at ${heist.x}, ${heist.z}`);
          const aim = nextCorner(heist, to) ?? to;
          const [x, z] = [aim.x - heist.x, aim.z - heist.z];
          const far = Math.hypot(x, z) || 1;
          heist = { ...tick(heist, FRAME, { x: x / far, z: z / far }), safeFor: 9, timeLeft: 99 };
        }
      }
    }
  });
});

describe('a whole run', () => {
  /** All three stages with everyone on patrol, staying close to the walls. */
  function wholeRun(waitFirst: number): Heist {
    let heist = takeFrom(go(wait(start(), waitFirst), [-19.6, 0], [-19.6, -2.5]), 1);
    expect(heist.stage).toBe(1);
    heist = takeFrom(go(heist, [-19, -3.6], [17.2, -3.6]), 10);
    expect(heist.stage).toBe(2);
    heist = takeFrom(go(heist, [17.2, -3.6], [17.2, 4.8], [14.8, 4.8], [14.8, 22.8], [18, 22.8], [18, 23.7]), 7);
    expect(heist.stage).toBe(3);
    heist = takeFrom(go(heist, [17.2, 24.4], [17.2, 26], [14.8, 26], [14.8, 37.2], [34, 37.2]), 11);
    expect(lettersOf(heist)).toBe('BUNK');
    return act(go(heist, [36, 38.4], [-21.6, 38.4], [-21.6, 42], [-23, 42]));
  }

  it.each([0, 1, 2, 3, 4, 5])('is won by a perfect run that nobody catches, starting after %i seconds', (waitFirst) => {
    const heist = wholeRun(waitFirst);
    expect(heist.status).toBe('won');
    expect([heist.guardCatches, heist.classStrikes]).toEqual([0, 0]);
    expect(titleFor(heist)).toBe('won');
    expect(score(heist)).toBeGreaterThan(900);
    expect(score(heist)).toBeLessThanOrEqual(1000);
  });

  it('is lost by doing nothing', () => {
    const lost = wait(start(), TIME_LIMIT + 1);
    expect(lost.status).toBe('lost');
    expect(titleFor(lost)).not.toBe('won');
    expect(score(lost)).toBe(0);
  });

  it('keeps later rooms shut until their stage', () => {
    for (const [stage, room] of [[1, 7], [1, 11], [2, 11]] as const) {
      const refused = act(putAt(start(stage), doorOf(room)));
      expect(refused.place).toBeUndefined();
      expect(refused.message).toContain(`APJ ${nextChit(refused)}`);
    }
    expect(act(putAt(start(2), doorOf(7))).place).toBe(7);
  });

  it('only lets the player on the bus with all four chits', () => {
    const early = act(putAt({ ...start(3), chits: [1, 10, 7] }, BUS_STOP));
    expect(early.status).toBe('playing');
    expect(act(putAt({ ...start(3), chits: [1, 10, 7, 11] }, BUS_STOP)).status).toBe('won');
  });
});

describe('the demo', () => {
  it('is stage 2 alone, and is won by leaving APJ 7 with the chit', () => {
    let heist = start(2, true);
    expect(heist.timeLeft).toBe(DEMO_TIME_LIMIT);
    heist = go(heist, [14.8, 8], [14.8, 22.8], [18, 22.8], [18, 23.7]);
    heist = takeFrom(heist, 7);
    expect(heist.status).toBe('won');
    expect(heist.stage).toBe(2);
    expect(score(heist)).toBeLessThanOrEqual(1000);
  });

  it('is lost by doing nothing', () => {
    expect(wait(start(2, true), DEMO_TIME_LIMIT + 1).status).toBe('lost');
  });
});

describe('rooms of other stages', () => {
  it('stay shut in the demo, because they have no chit', () => {
    for (const room of [1, 10, 11]) expect(act(putAt(start(2, true), doorOf(room))).place).toBeUndefined();
    expect(act(putAt(start(2, true), doorOf(8))).place).toBe(8);
  });
});

describe('time', () => {
  // One clock runs through all three stages.
  it.each([[1, false, TIME_LIMIT], [2, false, TIME_LIMIT], [3, false, TIME_LIMIT], [2, true, DEMO_TIME_LIMIT]] as const)(
    'runs out in stage %i (demo: %s) after exactly %i seconds',
    (stage, isDemo, limit) => {
      const almost = { ...start(stage, isDemo), safeFor: 999 };
      const before = tick(almost, limit - 0.025);
      expect(before.status).toBe('playing');
      expect(before.timeLeft).toBeCloseTo(0.025);
      const after = tick(before, 0.025);
      expect(after.status).toBe('lost');
      expect(titleFor(after)).toBe('lost');
    },
  );

  it('counts catching the bus at the very last moment as a win', () => {
    const lastMoment = putAt({ ...start(3), chits: [1, 10, 7, 11], timeLeft: 0.001 }, BUS_STOP);
    expect(tick(act(lastMoment), 1).status).toBe('won');
  });

  it('gets 8 seconds and a plane from each chai, once', () => {
    expect(CHAI_ROOMS).toEqual([2, 3, 4, 5, 6, 8, 9]);
    for (const room of CHAI_ROOMS) {
      const heist = putAt(start(), roomById(room).item, room);
      const after = act(heist);
      expect(after.timeLeft).toBe(TIME_LIMIT + CHAI_TIME);
      expect(after.planes).toBe(heist.planes + 1);
      expect(itemHere(after)).toBeUndefined();
      expect(act(after).timeLeft).toBe(after.timeLeft);
    }
  });
});

describe('chits', () => {
  it('are in APJ 1, 10, 7 and 11 only, once each', () => {
    expect(Object.values(STAGE_CHITS).flat()).toEqual([1, 10, 7, 11]);
    expect(ROOMS.filter(({ chit }) => chit).map(({ id }) => id)).toEqual([1, 7, 10, 11]);
    const taken = act(putAt(start(), roomById(1).item, 1));
    expect(taken.chits).toEqual([1]);
    expect(actionHere(taken)?.kind).not.toBe('chit');
  });

  it('never take away planes from someone with a lot of chai', () => {
    const rich = act({ ...putAt(start(), roomById(1).item, 1), planes: 7 });
    expect(rich.planes).toBe(7);
  });
});

describe('guards', () => {
  const beside = (heist: Heist) => ({ ...heist, x: -11, z: -0.72, age: 0, safeFor: 0, alarm: 0.999, memories: {}, delays: {} });

  it('warn twice, and end the run the third time', () => {
    let heist: Heist = { ...start(), chits: [1] };
    for (let catches = 1; catches <= LIVES; catches++) {
      heist = tick(beside(heist), 0.01);
      expect(heist.guardCatches).toBe(catches);
      expect(heist.classStrikes).toBe(0);
      expect(heist.chits).toEqual([1]);
      expect(heist.status).toBe(catches === LIVES ? 'lost' : 'playing');
      if (catches < LIVES) expect({ x: heist.x, z: heist.z }).toEqual(heist.checkpoint);
    }
    expect(titleFor(heist)).toBe('caught');
    expect(score(heist)).toBe(125);
  });

  it('keep looking at a moving player, until a paper plane', () => {
    let heist: Heist = tick({ ...start(), safeFor: 0, x: -9.5, z: -0.35 }, 0.015);
    const [before] = watchersNow(heist);
    expect(before?.mood).toBe('tracking');
    heist = tick({ ...heist, z: 1.6 }, 0.015);
    const [after] = watchersNow(heist);
    expect(after?.mood).toBe('tracking');
    expect(after?.angle).not.toBe(before?.angle);
    expect(after?.x).toBeCloseTo(before!.x);
    heist = tick(throwPlane(heist), FRAME);
    expect(heist.seenBy).toBeUndefined();
    expect(heist.memories).toEqual({});
  });
});

describe('seeing', () => {
  const watcher: Watcher = { key: 'test', role: 'Guard', x: 0, z: 0, angle: 0, arc: 0.6, range: 8, isOff: false, isMoving: false, mood: 'patrolling' };

  it('is stopped by furniture, distance, and looking the other way', () => {
    expect(canSee(watcher, { x: 0, z: 4 }, 1, [])).toBe(true);
    expect(canSee(watcher, { x: 0, z: 4 }, 1, [{ x: 0, z: 2, width: 3, depth: 1, kind: 'desk' }])).toBe(false);
    expect(canSee({ ...watcher, range: 3.9 }, { x: 0, z: 4 }, 1, [])).toBe(false);
    expect(canSee({ ...watcher, angle: Math.PI }, { x: 0, z: 4 }, 1, [])).toBe(false);
    expect(canSee({ ...watcher, isOff: true }, { x: 0, z: 4 }, 1, [])).toBe(false);
  });

  it('is off in APJ 11 when the power goes', () => {
    expect([4.9, 5.1, 7.9, 8.1].map((age) => isBlackout(11, age))).toEqual([false, true, true, false]);
    expect(isBlackout(1, 6)).toBe(false);
    const [professor] = watchersNow(inClass({ place: 11, age: 6 }));
    expect(professor?.isOff).toBe(true);
  });

  it('is only fooled by a plane if it is a person', () => {
    const watchers = watchersNow(throwPlane(inClass({ place: 10 })));
    expect(watchers.map(({ role, isOff }) => [role, isOff])).toEqual([['Professor', true], ['CCTV', false]]);
  });

  it('has a second examiner in APJ 7', () => {
    expect(watchersNow(inClass({ place: 7 })).map(({ role }) => role)).toEqual(['Professor', 'Examiner']);
  });

  it('remembers the last place, then gives up', () => {
    let heist = wait(inClass(), 0.3);
    expect(watchersNow(heist)[0]?.mood).toBe('tracking');
    heist = tick({ ...heist, x: 0.91 }, FRAME);
    heist = tick({ ...heist, x: 5 }, FRAME);
    expect(watchersNow(heist)[0]?.mood).toBe('searching');
    expect(heist.memories.Professor?.x).toBe(0.91);
    expect(wait(heist, 3.7).memories.Professor).toBeUndefined();
  });
});

describe('lecturers', () => {
  it('ask for an excuse, stop the clock, and believe a good one once in each room', () => {
    let heist = wait(inClass(), 1.35);
    expect(heist.excuse?.choices).toHaveLength(3);
    const { timeLeft } = heist;
    heist = wait(heist, 0.5);
    expect(heist.timeLeft).toBe(timeLeft);
    heist = answer(heist, heist.excuse!.good);
    expect([heist.classStrikes, heist.excusedIn, heist.excuse]).toEqual([0, [1], undefined]);
    heist = tick({ ...heist, age: 0, safeFor: 0, alarm: 0.999, memories: {}, delays: {} }, 0.01);
    expect(heist.classStrikes).toBe(1);
    expect(heist.excuse).toBeUndefined();
  });

  it('give a strike for a bad excuse, for silence, and at 60% doubt', () => {
    const asked = wait(inClass(), 1.35);
    expect(answer(asked, (asked.excuse!.good + 1) % 3).classStrikes).toBe(1);
    expect(tick(asked, EXCUSE_TIME - 0.5).classStrikes).toBe(0);
    expect(tick(asked, EXCUSE_TIME + 0.05).classStrikes).toBe(1);
    expect(tick(inClass({ doubt: 60, alarm: 0.999 }), FRAME).classStrikes).toBe(1);
    expect(tick(inClass({ doubt: 58, alarm: 0.999 }), FRAME).excuse).toBeDefined();
  });

  it('end the run at the third strike', () => {
    const lost = tick(inClass({ doubt: 99, alarm: 0.999, classStrikes: LIVES - 1 }), FRAME);
    expect(lost.status).toBe('lost');
    expect(titleFor(lost)).toBe('caught');
  });
});

describe('sitting', () => {
  it('hides the player, cools the doubt, and puts them back exactly where they stood', () => {
    let heist = sitOrStand(inClass({ x: 1.56, z: 4.41, doubt: 67, alarm: 0.4 }));
    expect(heist.seat?.isTaken).toBe(false);
    const { x } = heist;
    expect(tick(heist, FRAME, { x: 1, z: 0 }).x).toBe(x);
    heist = wait(heist, 4);
    expect(heist.alarm).toBe(0);
    expect(heist.doubt).toBeLessThan(40);
    heist = act(heist);
    expect([heist.x, heist.z, heist.seat]).toEqual([1.56, 4.41, undefined]);
  });

  it('works on benches too, but not on a chair with someone in it', () => {
    expect(sitOrStand({ ...start(), x: 10, z: -1.4 }).seat?.isBench).toBe(true);
    const beside = inClass({ x: -6.71, z: 0.15 });
    expect(seatNear(beside, 1)?.isTaken).toBe(true);
    expect(sitOrStand(beside).seat).toBeUndefined();
    expect(sitOrStand({ ...beside, x: -5.29 }).seat).toBeDefined();
  });
});

describe('paper planes', () => {
  it('fly one at a time, and run out', () => {
    let heist = throwPlane(start());
    expect(throwPlane(heist).planes).toBe(2);
    heist = throwPlane({ ...heist, planes: 0, decoyFor: 0 });
    expect([heist.planes, heist.decoyFor]).toEqual([0, 0]);
  });
});

describe('the score', () => {
  it('is 700 for the bus, plus up to 200 for time and 50 for each strike left', () => {
    const won: Heist = { ...start(), status: 'won' };
    expect(score(won)).toBe(1000);
    expect(score({ ...won, timeLeft: 0, classStrikes: 2 })).toBe(700);
    expect(score({ ...won, timeLeft: 75, classStrikes: 1 })).toBe(850);
  });

  it('never leaves 0 to 1000', () => {
    expect(score({ ...start(), status: 'won', timeLeft: 999 })).toBe(1000);
    expect(score({ ...start(), status: 'lost', chits: [1, 10, 7, 11] })).toBe(500);
    expect(score({ ...start(), status: 'lost' })).toBe(0);
  });
});
