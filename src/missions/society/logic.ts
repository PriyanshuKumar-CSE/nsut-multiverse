import type { MissionResult, Stage } from '../../core/mission';

export const duration = { 1: 40000, 2: 45000, 3: 45000 };
export const goal = 30;
/** How long a message that replaced another one ignores taps, because they were meant for the old one. */
export const SWAP_GRACE_MS = 500;
export const clubs = ['Byte Brigade', 'Patch Patrol', 'Wire Wizards', 'Mic Check', 'Puzzle Pack'];
export type Task = { kind: 'task' | 'big' | 'spam' | 'important'; taps: number; club: number; serial: number; ignoresTapsUntil?: number };
export interface Inbox {
  stage: Stage;
  unread: number;
  spam: number;
  elapsed: number;
  next: number;
  serial: number;
  call: boolean;
  slots: (Task | null)[];
  hits: number[];
}

export function inbox(stage: Stage = 1): Inbox {
  return {
    stage,
    unread: 20,
    spam: 0,
    elapsed: 0,
    next: 0,
    serial: 0,
    call: false,
    slots: Array(9).fill(null),
    hits: clubs.map(() => 0),
  };
}
export function label(task: Task): string {
  switch (task.kind) {
    case 'important':
      return 'IMPORTANT';
    case 'spam':
      return 'SPAM';
    case 'big':
      return 'BIG ×' + task.taps;
    case 'task':
      return ['Poster', 'Reel', 'Minutes', 'Caption', 'Budget'][task.club]!;
  }
}

// When the board fills, the oldest message scrolls away but stays unread.
function arrive(s: Inbox, random: () => number) {
  const free = s.slots.flatMap((slot, i) => (slot ? [] : [i]));
  const oldest = s.slots.reduce(
    (index, slot, i) => (slot && slot.serial < (s.slots[index]?.serial ?? Infinity) ? i : index),
    0,
  );
  const index = free.length ? free[Math.floor(random() * free.length)]! : oldest;
  const n = ++s.serial;
  const kind = s.stage === 3 ? (n % 4 === 0 ? 'important' : 'spam') : n % 4 === 0 ? 'big' : 'task';
  s.slots[index] = {
    kind,
    taps: kind === 'big' ? 3 : 1,
    club: (n - 1) % clubs.length,
    serial: n,
    ignoresTapsUntil: free.length ? 0 : s.elapsed + SWAP_GRACE_MS,
  };
  s.unread++;
  if (s.stage === 2 && n % 8 === 0) s.call = true;
}

export function advance(s: Inbox, ms: number, random = Math.random) {
  s.elapsed = Math.min(duration[s.stage], s.elapsed + ms);
  while (s.next <= s.elapsed && s.next < duration[s.stage] && s.unread < 99 && s.spam < goal) {
    arrive(s, random);
    s.next += { 1: 1250, 2: 900, 3: 720 }[s.stage];
  }
}

export function whack(s: Inbox, index: number) {
  if (s.call) {
    s.call = false;
    return 'Call declined. Try an email.';
  }
  const task = s.slots[index];
  if (!task) return 'Missed! Blame campus Wi-Fi.';
  if (s.elapsed < (task.ignoresTapsUntil ?? 0)) return 'New message! Look again.';
  if (--task.taps > 0) return task.taps + ' more to finish the poster!';
  s.slots[index] = null;
  if (task.kind === 'important') {
    s.unread += 10;
    return 'IMPORTANT! +10 unread';
  }
  s.hits[task.club]!++;
  s.unread = Math.max(0, s.unread - 1);
  if (task.kind === 'spam') s.spam++;
  return [
    'Just one more tiny edit.',
    'Final_final_v8 approved!',
    'The projector lives!',
    'Mic check. Again.',
    'Deadline decoded!',
  ][task.club]!;
}

export function score(unread: number) {
  return Math.max(0, Math.min(1000, 1000 - unread * 10));
}

// Resolve the final strike before a simultaneous deadline.
export function resolve(s: Inbox): MissionResult | undefined {
  const points = score(s.unread);
  if (s.unread >= 99)
    return {
      outcome: 'lose',
      score: points,
      titleId: 'overflow',
      reason: '99 unread. Even the mute button resigned.',
    };
  if (s.spam >= goal) {
    const favourite = clubs[s.hits.indexOf(Math.max(...s.hits))];
    return {
      outcome: 'win',
      score: points,
      titleId: 'left',
      reason: favourite + ' recruited you. Another group invite!',
    };
  }
  if (s.elapsed < duration[s.stage]) return;
  if (s.stage === 3)
    return { outcome: 'lose', score: points, titleId: 'seen', reason: s.spam + '/30 spam cleared. Typing…' };
  s.stage = s.stage === 1 ? 2 : 3;
  s.elapsed = s.next = s.serial = 0;
  s.call = false;
  s.slots.fill(null);
}
