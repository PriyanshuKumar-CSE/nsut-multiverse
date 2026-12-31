import { describe, expect, it } from 'vitest';
import { playCarefully } from './careful-player';
import { FEST_BANNERS, GHOST_ROUTES, isNearGhost, newGhost, type Banner } from './hurdles';
import { BANNER_LINES, BOO_LINES, CAUGHT_LINES, GHOST_CLASS_LINES, KNOCK_LINES, MUTTERS, SHOUTS, STUCK_SHOUTS, TEACHER_LINES } from './lines';
import {
  DUCK_MS,
  FULL_HEARTS,
  DEMO,
  INTRO_MS,
  LONGEST_WIN_MS,
  PATIENCE_MS,
  PLAYER_RADIUS,
  ROOF_MS,
  SIGHT,
  STAGES,
  STUCK_MS,
  bannersUp,
  currentGoal,
  duck,
  hasKey,
  hideOrLeave,
  isGateShut,
  newEscape,
  patienceOf,
  roomNearby,
  score,
  sees,
  skipIntro,
  tick,
  titleFor,
  type Escape,
  type Guard,
} from './logic';
import { HIDING_ROOMS, ROOMS, canSee, distance, fits, inFrontOf, isOpen, nextSpot, roomNamed, walkingDistance, wayTo, type Point } from './map';

/** Always gives the same "random" numbers, so every test run is the same. */
function fixedRandom(seed = 1): () => number {
  let value = seed * 7919;
  return () => {
    value = (value * 16_807) % 2_147_483_647;
    return value / 2_147_483_647;
  };
}

const STAGE_LIST = [1, 2, 3] as const;
const SEEDS = Array.from({ length: 16 }, (_, index) => index + 1);
const start = (stage: 1 | 2 | 3 = 1, oneStageOnly = false, seed = 1) => newEscape(stage, oneStageOnly, fixedRandom(seed));
const untilSneaking = (escape: Escape) => tick(escape, INTRO_MS);
/** A stage with nobody else in it, and the player at this spot. */
const alone = (stage: 1 | 2 | 3, player: Point, more: Partial<Escape> = {}): Escape => ({
  ...untilSneaking(start(stage, true)),
  player,
  trail: [player],
  guards: [],
  ambushesLeft: [],
  ...more,
});
const inFront = (id: string) => inFrontOf(roomNamed(id));
const stairs = (escape: Escape) => inFront(currentGoal(escape).room);

const guardAt = (spot: Point, facing: number, more: Partial<Guard> = {}): Guard => ({
  id: 0,
  kind: 'patrol',
  ...spot,
  facing,
  mode: 'patrol',
  modeMs: 0,
  leg: 0,
  direction: 1,
  target: spot,
  ...more,
});

/** Plays until something is true, or the end. */
function playUntil(escape: Escape, isReady: (now: Escape) => boolean): Escape {
  for (let steps = 0; steps < 10_000 && escape.status === 'playing' && !isReady(escape); steps++) escape = playCarefully(escape);
  return escape;
}
function playAll(escape: Escape): { end: Escape; ms: number } {
  let ms = 0;
  for (; escape.status === 'playing' && ms < 400_000; ms += 50) escape = playCarefully(escape);
  return { end: escape, ms };
}

describe('a whole Escape', () => {
  const careful = SEEDS.map((seed) => ({ seed, ...playAll(start(1, false, seed)) }));
  const wins = careful.filter(({ end }) => end.status === 'won');

  it('is won by a careful player, unless they are very unlucky', () => {
    expect(wins.length).toBeGreaterThanOrEqual(SEEDS.length - 1);
    for (const { end } of wins) {
      expect(end.stagesPassed).toBe(3);
      expect(titleFor(end)).toBe('escaped');
      expect(score(end)).toBe(400 + 200 * end.hearts);
    }
  });

  it('lasts 100 to 150 seconds when won', () => {
    for (const { seed, ms } of wins) {
      expect(ms, `seed ${seed}`).toBeGreaterThanOrEqual(100_000);
      expect(ms, `seed ${seed}`).toBeLessThanOrEqual(150_000);
    }
  });

  it('cannot be won in under 100 seconds, even by someone who is at every goal at once', () => {
    let escape = start();
    let ms = 0;
    for (; escape.status === 'playing' && ms < 200_000; ms += 50) {
      const spot = stairs(escape);
      const atGoal: Escape = { ...skipIntro(escape), player: spot, guards: [], ghosts: [], ambushesLeft: [], bannersDown: FEST_BANNERS.map(({ id }) => id) };
      escape = tick(currentGoal(atGoal).kind === 'key' ? hideOrLeave(atGoal) : { ...atGoal, hidingIn: undefined }, 50);
    }
    expect(escape.status).toBe('won');
    expect(ms).toBeGreaterThanOrEqual(100_000);
  });

  it('cannot be won after 150 seconds, however slow the first floors were', () => {
    // Everything as late as it can be: each floor passed as its bell rings, with two hearts lost.
    let escape = start();
    let ms = 0;
    const pass = (more: Partial<Escape> = {}) => {
      for (; escape.phase !== 'sneaking'; ms += 50) escape = tick(escape, 50);
      escape = { ...escape, guards: [], ghosts: [], ambushesLeft: [], ...more };
      for (; escape.msLeft > 50; ms += 50) escape = tick(escape, 50);
      escape = tick({ ...escape, player: stairs(escape) }, 50);
      ms += 50;
    };
    pass();
    pass();
    expect(escape.stage).toBe(3);
    expect(escape.msLeft).toBeGreaterThan(20_000); // enough to run it
    const spot = escape.player;
    for (const hearts of [2, 1]) {
      for (; escape.phase !== 'sneaking'; ms += 50) escape = tick(escape, 50);
      escape = tick({ ...escape, graceMs: 0, guards: [guardAt(spot, 0)] }, 50);
      ms += 50;
      expect(escape.hearts).toBe(hearts);
    }
    pass({ goalIndex: 1 });
    for (; escape.status === 'playing'; ms += 50) escape = tick(escape, 50);
    expect(escape.status).toBe('won');
    expect(ms).toBeLessThanOrEqual(LONGEST_WIN_MS);
  });

  it('is lost by doing nothing, in stage 1', () => {
    let escape = start();
    for (let ms = 0; ms < 200_000 && escape.status === 'playing'; ms += 50) escape = tick(escape, 50);
    expect(escape.status).toBe('lost');
    expect(escape.stage).toBe(1);
    expect(titleFor(escape)).toBe('lostEarly');
  });

  it('gives full marks for never being caught', () => {
    expect(score({ ...start(), status: 'won', hearts: FULL_HEARTS })).toBe(1000);
  });

  it('carries hearts into the next stage, and forgives the teachers', () => {
    const next = tick({ ...alone(1, inFront('5-STAIRS-NW')), oneStageOnly: false, hearts: 2, totalMs: 40_000, patience: { '4-O': 0 } }, 10);
    expect(next.stage).toBe(2);
    expect(next.phase).toBe('intro');
    expect(next.hearts).toBe(2);
    expect(patienceOf(next, '4-O')).toBe(PATIENCE_MS);
  });

  it('ends on the roof, also in Demo Mode', () => {
    const roof = tick({ ...alone(3, inFront('8A-STAIRS-UP-E')), goalIndex: 1 }, 10);
    expect(roof.phase).toBe('roof');
    expect(tick(roof, ROOF_MS - 100).status).toBe('playing');
    expect(tick(roof, ROOF_MS).status).toBe('won');
  });

  it('lets the player skip the card, but not with a key held since the last floor', () => {
    const card = start();
    expect(skipIntro(tick(card, 800)).phase).toBe('intro');
    expect(skipIntro(tick(card, 900)).phase).toBe('sneaking');
    const sneaking = untilSneaking(card);
    expect(skipIntro(sneaking)).toBe(sneaking);
  });

  it('keeps the stairs shut until it is time, and says so', () => {
    const early = { ...alone(1, inFront('5-STAIRS-NW')), oneStageOnly: false };
    expect(isGateShut(early)).toBe(true);
    expect(tick(early, 1000).stage).toBe(1);
    const later = tick(early, 30_000);
    expect(later.stage).toBe(2);
    expect(isGateShut({ ...early, oneStageOnly: true })).toBe(false);
  });

  it('ignores everything after the end', () => {
    const end: Escape = { ...alone(1, inFront('4-O')), status: 'lost' };
    expect(hideOrLeave(tick(end, 1000, { x: 1, y: 0 }))).toEqual(end);
  });
});

describe('each stage', () => {
  it.each(STAGE_LIST)('stage %s can be won every time, even alone', (stage) => {
    for (const seed of SEEDS) expect(playAll(start(stage, true, seed)).end.status, `seed ${seed}`).toBe('won');
  });

  it.each(STAGE_LIST)('stage %s is lost exactly when the bell rings', (stage) => {
    const { limitMs } = STAGES[stage];
    const waiting = alone(stage, STAGES[stage].start, { msLeft: limitMs });
    expect(tick(waiting, limitMs - 1).status).toBe('playing');
    expect(tick(waiting, limitMs).status).toBe('lost');
  });

  it.each(STAGE_LIST)('stage %s counts reaching the stairs as the bell rings as a win', (stage) => {
    const goalIndex = STAGES[stage].goals.length - 1;
    const spot = inFront(STAGES[stage].goals[goalIndex]!.room);
    const after = tick(alone(stage, spot, { msLeft: 10, goalIndex }), 10);
    expect(after.stagesPassed).toBe(1);
    expect(after.status).not.toBe('lost');
  });

  it('counts reaching the stairs as a guard arrives as a win too', () => {
    const spot = inFront('5-STAIRS-NW');
    expect(tick(alone(1, spot, { hearts: 1, guards: [guardAt(spot, 0)] }), 10).status).toBe('won');
  });

  it.each(STAGE_LIST)('stage %s is lost at the third capture, and not before', (stage) => {
    const spot = STAGES[stage].start;
    const catcher = [guardAt(spot, 0)];
    for (const [hearts, status] of [[3, 'playing'], [2, 'playing'], [1, 'lost']] as const) {
      const caught = tick(alone(stage, spot, { hearts, guards: catcher }), 10);
      expect(caught.phase).toBe('caught');
      expect(caught.hearts).toBe(hearts - 1);
      expect(tick(caught, 2100).status).toBe(status);
    }
  });

  it('gives a different Title for losing to the boss', () => {
    expect(titleFor({ ...start(2), status: 'lost' })).toBe('lostEarly');
    expect(titleFor({ ...start(3), status: 'lost' })).toBe('lostToBoss');
  });

  it('needs the key before the roof stairs open', () => {
    const atStairs = tick(alone(3, inFront('8A-STAIRS-UP-E')), 50);
    expect(atStairs.phase).toBe('sneaking');
    const atLab = alone(3, inFront('5-LAB-E'));
    expect(hasKey(atLab, '5-LAB-E')).toBe(true);
    const withKey = hideOrLeave(atLab);
    expect(hasKey(withKey, '5-LAB-E')).toBe(false);
    expect(currentGoal(withKey).room).toBe('8A-STAIRS-UP-E');
    expect(withKey.news?.line).toContain('KEY');
  });
});

describe('Demo Mode', () => {
  const demos = () => SEEDS.map((seed) => playAll(start(3, true, seed)));

  it('takes about 30 seconds', () => {
    const times = demos().map(({ ms }) => ms).sort((a, b) => a - b);
    expect(times[0]).toBeGreaterThan(18_000);
    expect(times[8]).toBeGreaterThan(24_000);
    expect(times[8]).toBeLessThan(33_000);
    expect(times.at(-1)).toBeLessThan(40_000);
  });

  it('still has the key, a guard, the ghosts and the ambush', () => {
    const demo = start(3, true);
    expect(currentGoal(demo).kind).toBe('key');
    expect(demo.guards).toHaveLength(DEMO.patrols.length);
    expect(demo.ghosts).toHaveLength(GHOST_ROUTES.length);
    expect(demo.ambushesLeft).toHaveLength(DEMO.ambushes.length);
  });

  it('has clear patrols, and nobody near the start', () => {
    for (const route of DEMO.patrols) route.slice(1).forEach((spot, index) => expect(canSee(2, route[index]!, spot)).toBe(true));
    expect(fits(2, DEMO.start.x, DEMO.start.y, PLAYER_RADIUS)).toBe(true);
    for (const seed of SEEDS) {
      for (const guard of start(3, true, seed).guards) expect(distance(guard, DEMO.start)).toBeGreaterThan(SIGHT.far);
    }
  });
});

describe('hiding', () => {
  it('works beside a classroom door, and nowhere else', () => {
    expect(roomNearby(alone(1, inFront('4-O')))?.id).toBe('4-O');
    expect(roomNearby(alone(1, { x: 543, y: 750 }))).toBeUndefined();
    expect(roomNearby(alone(1, inFront('8A-OFFICE-W')))?.kind).not.toBe('office');
  });

  it('keeps the player safe from a guard at the door', () => {
    const spot = inFront('4-O');
    const hidden = hideOrLeave(alone(1, spot, { guards: [guardAt({ x: spot.x + 20, y: spot.y + 20 }, -2.4)] }));
    expect(hidden.hidingIn).toBe('4-O');
    expect(tick(hidden, 2000).hearts).toBe(3);
  });

  it('lasts until the teacher runs out of patience, and then that room is shut', () => {
    const hidden = hideOrLeave(alone(1, inFront('4-O')));
    expect(tick(hidden, PATIENCE_MS - 50).hidingIn).toBe('4-O');
    const out = tick(hidden, PATIENCE_MS);
    expect(out.hidingIn).toBeUndefined();
    expect(TEACHER_LINES).toContain(out.news?.line);
    expect(roomNearby(tick(out, 20_000))).toBeUndefined();
  });

  it('is forgiven slowly after leaving in time', () => {
    const out = hideOrLeave(tick(hideOrLeave(alone(1, inFront('4-O'))), 4000));
    expect(patienceOf(out, '4-O')).toBe(PATIENCE_MS - 4000);
    expect(patienceOf(tick(out, 2000), '4-O')).toBeCloseTo(PATIENCE_MS - 4000 + 700);
    expect(patienceOf(tick(out, 30_000), '4-O')).toBe(PATIENCE_MS);
  });

  it('cannot be used to walk through walls', () => {
    const hidden = hideOrLeave(alone(1, inFront('4-O')));
    expect(tick(hidden, 500, { x: 1, y: 0 }).player).toEqual(hidden.player);
  });
});

describe('guards', () => {
  const corridor = { x: 1000, y: 350 };
  const looking = (far: number, turn = 0) => alone(1, corridor, { guards: [guardAt({ x: corridor.x - far, y: 350 }, turn)] });
  const isSeen = (escape: Escape) => sees(escape, escape.guards[0]!);

  it('see only so far, and only in front of them', () => {
    expect(isSeen(looking(SIGHT.far - 1))).toBe(true);
    expect(isSeen(looking(SIGHT.far + 1))).toBe(false);
    expect(isSeen(looking(60, SIGHT.side - 0.01))).toBe(true);
    expect(isSeen(looking(60, SIGHT.side + 0.01))).toBe(false);
    expect(isSeen(looking(60, Math.PI))).toBe(false);
  });

  it('cannot see through walls, or into a classroom', () => {
    const insideCourtyard = { x: 543, y: 400 };
    const inSeating = { x: 440, y: 320 };
    expect(isSeen(alone(1, inSeating, { guards: [guardAt(insideCourtyard, Math.PI + 0.65)] }))).toBe(false);
    expect(isSeen({ ...looking(60), hidingIn: '8A-T' })).toBe(false);
  });

  it('are surprised for a moment, and then chase', () => {
    const seen = tick(looking(100), 50);
    expect(seen.guards[0]!.mode).toBe('alert');
    const chasing = tick(seen, 600);
    expect(chasing.guards[0]!.mode).toBe('chase');
    expect(tick(chasing, 1500).phase).toBe('caught');
  });

  it('give up after losing the player, and go back to their patrol', () => {
    const full = untilSneaking(start(1, true));
    const near = inFront('8A-T');
    const patrols = full.guards.map((guard) => (guard.id === 1 ? { ...guard, x: near.x - 70, y: 350, facing: 0 } : guard));
    let escape = tick({ ...full, player: near, trail: [near], ambushesLeft: [], guards: patrols }, 100);
    expect(escape.guards[1]!.mode).toBe('alert');
    escape = tick(hideOrLeave(escape), 6500);
    expect(escape.hidingIn).toBe('8A-T');
    expect(['return', 'patrol', 'pause']).toContain(escape.guards[1]!.mode);
  });

  it('never take 2 hearts for one mistake', () => {
    const caught = tick(alone(1, corridor, { guards: [guardAt(corridor, 0), guardAt(corridor, 0, { id: 1 })] }), 10);
    expect(caught.hearts).toBe(2);
    // Still standing on top of the player for a while.
    expect(tick(caught, 2000 + 2900).hearts).toBe(2);
    // Nor when the player gets up slowly, with somebody still there.
    expect(tick(caught, 2000 + 3100).hearts).toBe(2);
  });

  it('cannot take 2 hearts even if the game freezes for a moment', () => {
    expect(tick(alone(1, corridor, { guards: [guardAt(corridor, 0)] }), 4000).hearts).toBe(2);
  });
});

describe('fest banners', () => {
  const middleOf = ({ from, to }: Banner): Point => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  /** Just in front of a banner, and the way through it. */
  const facing = (banner: Banner, more: Partial<Escape> = {}) => {
    const { x, y } = middleOf(banner);
    const long = distance(banner.from, banner.to);
    const push = { x: (banner.to.y - banner.from.y) / long, y: (banner.from.x - banner.to.x) / long };
    return { escape: alone(2, { x: x - push.x * 10, y: y - push.y * 10 }, more), push };
  };

  it.each(FEST_BANNERS.map((banner) => [banner.id, banner] as const))('"%s" hangs from wall to wall, away from the start', (_, banner) => {
    expect(distance(banner.from, banner.to)).toBeGreaterThanOrEqual(24);
    for (const end of [banner.from, banner.to]) expect(fits(1, end.x, end.y, PLAYER_RADIUS)).toBe(false);
    expect(distance(middleOf(banner), STAGES[2].start)).toBeGreaterThan(40);
  });

  it.each(FEST_BANNERS.map((banner) => [banner.id, banner] as const))('"%s" lets someone who ducks through, and tangles anyone else', (_, banner) => {
    const { escape, push } = facing(banner);
    const under = tick(duck(escape), 300, push);
    expect(under.stuckMs).toBe(0);
    expect(under.ducked).toBe(1);
    expect(bannersUp(under)).toHaveLength(FEST_BANNERS.length);

    const tangled = tick(escape, 300, push);
    expect(tangled.stuckMs).toBeGreaterThan(0);
    expect(BANNER_LINES).toContain(tangled.news?.line);
    expect(tangled.hearts).toBe(3);
  });

  it('fall after a tangle, so nobody is caught by the same one twice', () => {
    const { escape, push } = facing(FEST_BANNERS[0]!);
    const tangled = tick(escape, 300, push);
    expect(bannersUp(tangled)).toHaveLength(FEST_BANNERS.length - 1);
    const free = tick(tangled, STUCK_MS.player, push);
    expect(free.stuckMs).toBe(0);
    expect(tick(free, 500, push).stuckMs).toBe(0);
  });

  it('stop a guard who is chasing, but not one on patrol', () => {
    const { escape, push } = facing(FEST_BANNERS[1]!);
    const { x, y } = escape.player;
    const angle = Math.atan2(push.y, push.x);
    const beyond = { x: x + push.x * 45, y: y + push.y * 45 };
    const chaser = guardAt({ x, y }, angle, { mode: 'chase', target: beyond });
    const after = tick({ ...escape, player: beyond, guards: [chaser] }, 300);
    expect(after.guards[0]!.mode).toBe('stuck');
    expect(bannersUp(after)).toHaveLength(FEST_BANNERS.length - 1);
    expect(after.hearts).toBe(3);
    // Harmless while tangled, even right next to the player.
    expect(tick({ ...after, player: { ...after.guards[0]! } }, STUCK_MS.guard - 400).hearts).toBe(3);
  });
});

describe('ghosts', () => {
  const corridor = { x: 1000, y: 350 };
  const haunted = (far: number, more: Partial<Escape> = {}) =>
    alone(3, corridor, { ghosts: [{ ...newGhost(GHOST_ROUTES[1]!, 0), x: corridor.x + far, y: 350 }], ...more });

  it('scare someone who is standing, without costing a heart, and go away', () => {
    const scared = tick(haunted(12), 50);
    expect(scared.stuckMs).toBeGreaterThan(0);
    expect(BOO_LINES).toContain(scared.news?.line);
    expect(scared.hearts).toBe(3);
    expect(isNearGhost(scared.ghosts[0]!, corridor)).toBe(false);
    expect(tick(scared, 6500).ghosts[0]!.awayMs).toBeGreaterThan(0);
  });

  it('float over someone who ducks a little early, and count once', () => {
    let escape = duck(haunted(24));
    escape = tick(escape, DUCK_MS);
    expect(escape.stuckMs).toBe(0);
    expect(escape.ducked).toBe(1);
    expect(tick(escape, 400).stuckMs).toBe(0);
  });

  it('leave students in class alone', () => {
    const hidden = { ...haunted(5), hidingIn: '8A-T' };
    expect(tick(hidden, 1000).stuckMs).toBe(0);
  });

  it('scare guards who are chasing', () => {
    const chaser = guardAt({ x: corridor.x + 20, y: 350 }, Math.PI, { mode: 'chase', target: corridor });
    const after = tick(haunted(15, { guards: [chaser], player: { x: 900, y: 350 } }), 150);
    expect(after.guards[0]!.mode).toBe('stuck');
  });

  it('never come back right beside the player', () => {
    let escape: Escape = { ...tick(haunted(12), 50), msLeft: 60_000 };
    for (let step = 0; step < 400; step++) {
      const next = tick({ ...escape, msLeft: 60_000 }, 50);
      if (escape.ghosts[0]!.awayMs > 0 && next.ghosts[0]!.awayMs === 0) expect(distance(next.ghosts[0]!, next.player)).toBeGreaterThan(140);
      escape = next;
    }
    expect(escape.ghosts[0]!.awayMs).toBe(0);
  });
});

describe('ducking', () => {
  it('is over after a moment, and holding it does not help', () => {
    const down = duck(alone(2, { x: 1000, y: 350 }));
    expect(down.duckMs).toBe(DUCK_MS);
    expect(duck(tick(down, 400)).duckMs).toBe(DUCK_MS - 400);
    expect(tick(down, DUCK_MS).duckMs).toBe(0);
  });

  it('is slower than walking', () => {
    const from = alone(1, { x: 1000, y: 350 });
    const walked = tick(from, 400, { x: 1, y: 0 }).player.x - 1000;
    const crept = tick(duck(from), 400, { x: 1, y: 0 }).player.x - 1000;
    expect(crept).toBeLessThan(walked);
    expect(crept).toBeGreaterThan(walked / 2);
  });
});

describe('noise', () => {
  const spot = { x: 1000, y: 350 };
  const tangled = (guard: Guard) => {
    const ghosts = [{ ...newGhost(GHOST_ROUTES[1]!, 0), x: 1005, y: 350 }];
    return tick(alone(3, spot, { ghosts, guards: [guard] }), 50);
  };

  it('brings guards who are close enough to hear, and nobody else', () => {
    expect(tangled(guardAt({ x: 1190, y: 350 }, 0)).guards[0]!.mode).toBe('investigate');
    expect(tangled(guardAt({ x: 1290, y: 240 }, 0)).guards[0]!.mode).toBe('patrol');
  });

  it('always leaves time to walk to the nearest class', () => {
    let escape = tangled(guardAt({ x: 1100, y: 350 }, 0));
    const front = inFront('8A-T');
    for (let ms = 0; ms < 4000 && !escape.hidingIn && escape.phase === 'sneaking'; ms += 50) {
      const push = { x: front.x - escape.player.x, y: front.y - escape.player.y };
      escape = distance(escape.player, front) < 20 ? hideOrLeave(escape) : tick(escape, 50, push);
    }
    expect(escape.hidingIn).toBe('8A-T');
    expect(escape.hearts).toBe(3);
  });
});

describe('the ambush from behind', () => {
  const ambushes = STAGE_LIST.flatMap((stage) =>
    SEEDS.map((seed) =>
      playUntil(untilSneaking(start(stage, true, seed)), ({ guards }) => guards.some(({ kind }) => kind === 'ambush')),
    ),
  ).filter(({ status }) => status === 'playing');
  const ambusherOf = ({ guards }: Escape) => guards.find(({ kind }) => kind === 'ambush')!;

  it('happens in every stage', () => {
    for (const stage of STAGE_LIST) expect(ambushes.filter((escape) => escape.stage === stage).length).toBeGreaterThan(9);
  });

  it('starts where the player just was, with a warning', () => {
    for (const escape of ambushes) {
      const ambusher = ambusherOf(escape);
      expect(ambusher.mode).toBe('alert');
      expect(distance(ambusher, escape.player)).toBeGreaterThan(95);
      expect(Math.min(...escape.trail.map((spot) => distance(spot, ambusher)))).toBeLessThan(1);
    }
  });

  it('can always be escaped, even by someone who takes half a second to react', () => {
    for (const ambush of ambushes) {
      const { floor } = STAGES[ambush.stage];
      // The nearest room that isn't towards the ambusher.
      const isAway = (front: Point) => distance(front, ambush.player) < distance(front, ambusherOf(ambush));
      const room = HIDING_ROOMS.filter((each) => patienceOf(ambush, each.id) > 7000 && canSee(floor, ambush.player, inFrontOf(each)))
        .filter((each) => isAway(inFrontOf(each)))
        .sort((a, b) => distance(inFrontOf(a), ambush.player) - distance(inFrontOf(b), ambush.player))[0]!;
      // Only the ambusher, so nobody else can spoil it.
      let escape: Escape = tick({ ...ambush, guards: [ambusherOf(ambush)], ambushesLeft: [] }, 500);
      for (let steps = 0; steps < 60 && !escape.hidingIn && escape.phase === 'sneaking'; steps++) {
        const front = inFrontOf(room);
        const push = { x: front.x - escape.player.x, y: front.y - escape.player.y };
        escape = roomNearby(escape) ? hideOrLeave(escape) : tick(escape, 50, push);
      }
      expect(escape.hidingIn).toBeDefined();
      // The ambusher has left before the teacher gets angry.
      const later = tick(escape, 7500); // even if a ghost or a banner got them first
      expect(later.hidingIn).toBeDefined();
      expect(later.hearts).toBe(ambush.hearts);
      expect(later.guards).toHaveLength(0);
    }
  });

  it('catches someone who just stands there', () => {
    const [ambush] = ambushes;
    expect(tick(ambush!, 3000).hearts).toBe(ambush!.hearts - 1);
  });
});

describe('the building', () => {
  it('has different names for its rooms, and the same rooms in Blocks 4 and 5', () => {
    expect(new Set(ROOMS.map(({ id }) => id)).size).toBe(ROOMS.length);
    const namesIn = (block: string) => ROOMS.filter((room) => room.block === block).map(({ id }) => id.slice(2));
    expect(namesIn('5')).toEqual(namesIn('4'));
  });

  it.each(STAGE_LIST)('lets the player reach every hiding room and goal in stage %s', (stage) => {
    const { floor, start: from, goals } = STAGES[stage];
    const way = wayTo(floor, from);
    for (const room of [...HIDING_ROOMS, ...goals.map((goal) => roomNamed(goal.room))]) {
      const front = inFrontOf(room);
      expect(fits(floor, front.x, front.y, PLAYER_RADIUS), room.id).toBe(true);
      expect(walkingDistance(way, front), room.id).toBeLessThan(5000);
    }
  });

  it('opens the courtyards only on the ground floor', () => {
    expect(isOpen(0, 543, 450)).toBe(true);
    expect(isOpen(1, 543, 450)).toBe(false);
    expect(isOpen(2, 543, 450)).toBe(false);
  });

  // The second floor has the same walls as the first, without the repairs.
  it.each([1, 2] as const)('never leaves the player stuck on a corner in stage %s, walking with arrow keys', (stage) => {
    const toKey = (push: number) => (push > 0.38 ? 1 : push < -0.38 ? -1 : 0);
    const { floor, start: from } = STAGES[stage];
    for (const room of HIDING_ROOMS) {
      const front = inFrontOf(room);
      const way = wayTo(floor, front);
      let escape = alone(stage, from, { bannersDown: FEST_BANNERS.map(({ id }) => id) });
      let push = { x: 0, y: 0 };
      for (let frame = 0; frame < 1500 && distance(escape.player, front) > 20; frame++) {
        if (frame % 3 === 0) {
          const spot = nextSpot(way, escape.player, 3);
          const far = distance(spot, escape.player) || 1;
          push = { x: toKey((spot.x - escape.player.x) / far), y: toKey((spot.y - escape.player.y) / far) };
        }
        // Walking over the goal must not end this walk.
        escape = { ...tick({ ...escape, msLeft: 60_000 }, 33, push), phase: 'sneaking', status: 'playing' };
      }
      expect(distance(escape.player, front), room.id).toBeLessThanOrEqual(20);
    }
  }, 20_000);

  it('keeps people out of the walls, even if the game freezes', () => {
    let escape = alone(1, { x: 543, y: 785 });
    for (let turn = 0; turn < 400; turn++) {
      escape = tick({ ...escape, msLeft: 60_000 }, 700, { x: Math.cos(turn * 2.4), y: Math.sin(turn * 2.4) });
      expect(isOpen(0, escape.player.x, escape.player.y)).toBe(true);
    }
  });

  it.each(STAGE_LIST)('has clear patrols in stage %s, and no guard near the start', (stage) => {
    const { floor, patrols, start: from } = STAGES[stage];
    for (const route of patrols) {
      route.slice(1).forEach((spot, index) => expect(canSee(floor, route[index]!, spot)).toBe(true));
    }
    for (const seed of SEEDS) {
      for (const guard of start(stage, false, seed).guards) expect(distance(guard, from)).toBeGreaterThan(SIGHT.far);
    }
  });
});

it('keeps the score between 0 and 1000', () => {
  for (const status of ['won', 'lost'] as const) {
    for (const hearts of [0, 1, 2, 3]) {
      for (const stagesPassed of [0, 1, 2, 3]) {
        const points = score({ ...start(), status, hearts, stagesPassed });
        expect(points).toBeGreaterThanOrEqual(0);
        expect(points).toBeLessThanOrEqual(1000);
      }
    }
  }
});

it('has words that fit on screen', () => {
  for (const line of [...TEACHER_LINES, ...KNOCK_LINES, ...GHOST_CLASS_LINES, ...BANNER_LINES, ...BOO_LINES, ...CAUGHT_LINES]) expect(line.length).toBeLessThanOrEqual(56);
  for (const line of [...SHOUTS, ...MUTTERS, ...STUCK_SHOUTS.banner, ...STUCK_SHOUTS.ghost]) expect(line.length).toBeLessThanOrEqual(28);
});
