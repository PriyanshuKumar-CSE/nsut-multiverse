// Everything shouted or said. Add more here: the game picks from these at random.
// Keep each one within the lengths checked in logic.test.ts, so they fit on screen.

/** What the Attendance Police shout while they chase you. */
export const SHOUTS: readonly string[] = [
  'ID card dikhao!',
  'Roll number 42! PRESENT?',
  'Oye! Class nahi hai?',
  '61 percent! SIXTY-ONE!',
  'Ruk! Sign karke ja!',
  'Medical certificate? AGAIN?',
  'No running! Also, STOP!',
  'Proxy? In MY corridor?',
];

/** What they mutter after losing you. */
export const MUTTERS: readonly string[] = ['Kahan gaya?', 'Must be the wind.', 'Chai break.', 'Hmm. Suspicious.'];

/** What a teacher says when you have hidden in their class for too long. */
export const TEACHER_LINES: readonly string[] = [
  '"You at the back. Solve this." OUT!',
  '"Which section are you even in?" OUT!',
  '"Since you are here, give the viva." OUT!',
  '"Assignment submit kiya?" OUT!',
];

/** The same, for a washroom. */
export const KNOCK_LINES: readonly string[] = ['"Bhai, jaldi! Line lagi hai!" OUT!', '"Andar so gaya kya?" OUT!'];

/** The same, on the floor where the teachers have been waiting for a long time. */
export const GHOST_CLASS_LINES: readonly string[] = [
  '"Attendance chahiye? Stay... FOREVER." OUT!',
  '"Roll number 13... you are ALIVE?" OUT!',
  '"This lecture never ends. NEVER." OUT!',
];

/** What happens when you walk into a fest banner. */
export const BANNER_LINES: readonly string[] = [
  'Tangled in a fest banner. The whole floor heard that.',
  'You are now part of the decoration. A loud part.',
  'The banner had sponsors. You had no eyes.',
];

/** What a ghost says when it gets you. */
export const BOO_LINES: readonly string[] = [
  '"BOO! Meri proxy laga de, bhai..."',
  '"BOO! Batch of 1998. Still at 74.9%..."',
  '"BOO! Notes hai kya?"',
];

/** What guards say when it happens to them. */
export const STUCK_SHOUTS = { banner: ['Yeh kya hai?!', 'Who hung this?!'], ghost: ['BHOOT! BHOOT!', 'Mummy!!'] } as const;

/** What happens when you are caught. */
export const CAUGHT_LINES: readonly string[] = [
  'Your roll number has been noted. In red.',
  'You said "Present, sir!" It did not help.',
  'Your ID card photo was used against you.',
];
