import type { MissionResult, Stage } from '../../core/mission';
export interface Input { x: number; y: number; hold: boolean; tap?: number }
export interface Mate { id: number; x: number; y: number; patience: number }

export const PATIENCE = 5, TILE = 80;
export const LEVELS = [
  { packets: 1, heat: 20, mates: 4, time: [35, 45, 25] },
  { packets: 1, heat: 20, mates: 6, time: [35, 45, 30] },
  { packets: 2, heat: 20, mates: 6, time: [40, 45, 30] },
  { packets: 2, heat: 14, mates: 9, time: [40, 32, 40] },
  { packets: 2, heat: 14, mates: 12, time: [40, 32, 50] },
];
export const CREAKY: [number, number][] = [[2, 2], [3, 4], [7, 2], [8, 4], [5, 5], [9, 3], [1, 4], [6, 3]];

export function create(stage: Stage = 1, level = 1) {
  const s = {
    stage, level, nextId: 0, timeLeft: 0, noise: 0, peak: 0, heat: 0, fed: 0, spawned: 0, spawnIn: 0,
    player: { x: 400, y: 300 }, tile: '',
    items: [{ name: 'Kettle', x: 850, y: 180 }, { name: 'Maggi', x: 120, y: 190 }, { name: 'Water', x: 700, y: 440 }, { name: 'Maggi', x: 300, y: 465 }].slice(0, 2 + LEVELS[level - 1]!.packets),
    mates: [] as Mate[],
    phase: 'quiet' as 'quiet' | 'warning' | 'near', phaseLeft: 0,
    hidden: false, result: undefined as MissionResult | undefined,
  };
  enter(s, stage);
  return s;
}
export type State = ReturnType<typeof create>;

function enter(s: State, stage: Stage) {
  s.stage = stage;
  s.timeLeft = LEVELS[s.level - 1]!.time[stage - 1]!;
  s.phase = 'quiet';
  s.phaseLeft = stage === 3 ? 6 : 3;
  s.spawnIn = 1;
  if (stage === 2) s.player = { x: 480, y: 340 };
}

function end(s: State, win: boolean, titleId: string, reason: string) {
  const score = Math.max(0, Math.min(1000, Math.round(1000 - 5 * s.peak)));
  s.result = { outcome: win ? 'win' : 'lose', score, titleId, reason };
}

const onPlank = (x: number, y: number) => CREAKY.some(([c, r]) =>
  x > c * TILE - 25 && x < (c + 1) * TILE + 25 && y > r * TILE - 25 && y < (r + 1) * TILE + 25);

// Every 4th mate waits on a plank; the rest stand on safe floor, apart from each other
function spot(s: State, rand: () => number) {
  if (s.nextId % 4 === 3) {
    const [c, r] = CREAKY[Math.floor(rand() * CREAKY.length)]!;
    return { x: c * TILE + 40, y: r * TILE + 40 };
  }
  let x = 0, y = 0;
  for (let i = 0; i < 60; i++) {
    x = 120 + rand() * 720; y = 170 + rand() * 300;
    if (!onPlank(x, y) && Math.hypot(x - s.player.x, y - s.player.y) > 130 &&
      s.mates.every(m => Math.hypot(x - m.x, y - m.y) > 75)) break;
  }
  return { x, y };
}

function addNoise(s: State, n: number) {
  s.noise = Math.min(100, s.noise + n);
  s.peak = Math.max(s.peak, s.noise);
}

export function step(s: State, dt: number, input: Input, rand = Math.random) {
  if (s.result) return;
  s.timeLeft -= dt;
  s.noise = Math.max(0, s.noise - 4 * dt);
  s.hidden = s.stage === 3 && input.hold;

  if (s.stage > 1) {
    s.phaseLeft -= dt;
    if (s.phaseLeft <= 0) {
      if (s.phase === 'quiet') { s.phase = 'warning'; s.phaseLeft = 1.5; }
      else if (s.phase === 'warning') { s.phase = 'near'; s.phaseLeft = 2; }
      else { s.phase = 'quiet'; s.phaseLeft = s.stage === 2 ? 2.5 + rand() * 2 : 5 + rand() * 3; }
    }
  }

  // Walking: stage 1, and stage 3 while not hiding the kettle
  if (s.stage !== 2 && !s.hidden) {
    const len = Math.max(1, Math.hypot(input.x, input.y));
    const p = s.player;
    p.x = Math.max(40, Math.min(920, p.x + (input.x / len) * 230 * dt));
    p.y = Math.max(140, Math.min(500, p.y + (input.y / len) * 230 * dt));
    const col = Math.floor(p.x / TILE), row = Math.floor(p.y / TILE), key = `${col},${row}`;
    if (key !== s.tile && CREAKY.some(([c, r]) => c === col && r === row)) addNoise(s, 16);
    s.tile = key;
  }

  if (s.stage === 1) {
    s.items = s.items.filter(i => Math.hypot(i.x - s.player.x, i.y - s.player.y) > 40);
    if (!s.items.length) return enter(s, 2);
  } else if (s.stage === 2) {
    if (input.hold) {
      s.heat += dt;
      if (s.phase === 'near') addNoise(s, 55 * dt);
    }
    if (s.heat >= LEVELS[s.level - 1]!.heat) return enter(s, 3);
  } else {
    if (s.phase === 'near' && !s.hidden) return end(s, false, 'caught', '"Whose kettle is this?"');
    s.spawnIn -= dt;
    if (s.spawnIn <= 0 && s.spawned < LEVELS[s.level - 1]!.mates) {
      s.spawnIn += 3;
        const { x, y } = spot(s, rand);
      s.spawned++;
      s.mates.push({ id: s.nextId++, x, y, patience: PATIENCE });
    }
    s.mates = s.mates.filter(m => {
      const touching = Math.hypot(m.x - s.player.x, m.y - s.player.y) < 45;
      if (!s.hidden && (touching || input.tap === m.id)) { s.fed++; return false; }
      m.patience -= dt;
      if (m.patience > 0) return true;
      addNoise(s, 35); // they shout and leave; a replacement comes
      s.spawned--;
      return false;
    });
    if (s.fed >= LEVELS[s.level - 1]!.mates) return end(s, true, 'win', 'The whole floor ate, and the warden slept.');
  }

  if (s.noise >= 100) end(s, false, 'caught', 'You were louder than the college fest.');
  else if (s.timeLeft <= 0) end(s, false, 'hungry', 'Time ran out. Your dinner is imagination.');
}
