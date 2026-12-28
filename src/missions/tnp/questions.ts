// Everything anyone says. Add your own jokes here: the tests check that they fit on screen.

/** Round 1. Stretching the truth works. Admitting it, or lying too much, doesn't. */
export interface ResumeQuestion {
  readonly question: string;
  readonly answers: readonly ResumeAnswer[];
}
export interface ResumeAnswer {
  readonly text: string;
  readonly isGood: boolean;
  readonly reaction: string;
}

/** Turns three jokes into a question, so that every one has exactly one good answer. */
function resume(
  question: string,
  jokes: Record<'stretch' | 'truth' | 'lie', readonly [text: string, reaction: string]>,
): ResumeQuestion {
  const answer = ([text, reaction]: readonly [string, string], isGood: boolean) => ({ text, reaction, isGood });
  return { question, answers: [answer(jokes.stretch, true), answer(jokes.truth, false), answer(jokes.lie, false)] };
}

export const RESUME_QUESTIONS: readonly ResumeQuestion[] = [
  resume('Your resume says "Team Leader". Which team?', {
    stretch: ['I led the group project. From the back.', 'Leading from behind. Very strategic.'],
    truth: ['I made the WhatsApp group. Then I muted it.', 'The founder AND the first to leave. Wow.'],
    lie: ['The national cricket team. Weekends only.', 'I also play there. Never seen you.'],
  }),
  resume('"Fluent in five languages." Which five?', {
    stretch: ['C, C++, Java, Python and Hinglish.', 'Finally, someone who can talk to our printer.'],
    truth: ['One. The other four are also Hindi.', 'Points for loyalty. Only for loyalty.'],
    lie: ['All of them. Including dolphin.', 'The dolphin on our panel disagrees.'],
  }),
  resume('You "managed a budget of one lakh". Really?', {
    stretch: ['Fest sponsorship. Some of it even arrived.', 'Money that never came? You understand finance.'],
    truth: ['It was board game money.', 'And you still went bankrupt, I assume.'],
    lie: ['One lakh crore. I rounded down.', 'Security, please check this person\'s bag.'],
  }),
  resume('It says "Machine Learning expert". Explain.', {
    stretch: ['I trained a model. It only says "75%".', 'It knows more than most students. Excellent.'],
    truth: ['The hostel washing machine. I am learning.', 'Come back when you reach the spin cycle.'],
    lie: ['The machines learned from me.', 'That explains the machines.'],
  }),
  resume('"Works well under pressure." What pressure?', {
    stretch: ['Four submissions, one night, one charger.', 'ONE charger? You have seen war.'],
    truth: ['A pressure cooker. It was for Maggi.', 'Technically correct. Emotionally, no.'],
    lie: ['I defuse bombs between lectures.', 'In which slot? We checked the timetable.'],
  }),
  resume('Skills: "Leadership, Teamwork, MS Word". Proof?', {
    stretch: ['I merged four people\'s Word files. Alone.', 'And the fonts MATCHED? You are a hero.'],
    truth: ['I can make text bold.', 'Please be bold somewhere else.'],
    lie: ['I invented MS Word. In MS Word.', 'Not responding. Like your invention.'],
  }),
  resume('An internship at "Home". What is that?', {
    stretch: ['A remote startup. Team of one, no politics.', 'No politics? Please teach us.'],
    truth: ['I was on the sofa. It was remote.', 'The sofa gave you a very poor reference.'],
    lie: ['I was CEO of Home. We had 900 floors.', 'And yet, no experience with lifts.'],
  }),
  resume('"Excellent attendance." Our records say 74.9%.', {
    stretch: ['That is 75%, with modern rounding.', 'Rounding UP! Send this one to Finance.'],
    truth: ['My friend has excellent attendance. For me.', 'Lovely. We will hire your friend.'],
    lie: ['I attended classes that did not exist.', 'So did the teacher. Still no.'],
  }),
  resume('You "built an app with 10,000 users". Which app?', {
    stretch: ['An attendance calculator. They all panicked.', 'You turned fear into growth. Very corporate.'],
    truth: ['Ten users. The zeros are for design.', 'The zeros were the best part.'],
    lie: ['The internet. You may have heard of it.', 'It was down this morning. Explain yourself.'],
  }),
  resume('Hobbies: "Reading". What did you read last?', {
    stretch: ['The syllabus. One night before. Twice.', 'A thriller fan! With such a sad ending.'],
    truth: ['This question.', 'And you still struggled with it.'],
    lie: ['Every book. The library is empty now.', 'So YOU have our copy. That is a fine.'],
  }),
  resume('"Public speaking." Where have you spoken?', {
    stretch: ['I said "Present, sir!" for a whole row.', 'Volume. Range. Teamwork. Beautiful.'],
    truth: ['I once asked for extra chutney. Quietly.', 'Did you get it? No? I see. Next.'],
    lie: ['On the moon. Great crowd.', 'There is no atmosphere there. Or here.'],
  }),
  resume('You know "Photoshop". What is your best work?', {
    stretch: ['My resume photo. I was asleep in it.', 'You look almost employed!'],
    truth: ['I know where the icon is.', 'Good. Please leave it there.'],
    lie: ['This building. I drew it last night.', 'Then go and fix the lift.'],
  }),
];

/** Round 3. The HR's mood decides which answer works. */
export const MOODS = ['corporate', 'bored', 'suspicious'] as const;
export type Mood = (typeof MOODS)[number];

/** What to say to each mood. */
export const MOOD_WANTS: Record<Mood, string> = {
  corporate: 'BUZZWORDS',
  bored: 'DRAMA',
  suspicious: 'THE TRUTH',
};

export interface HrQuestion {
  readonly question: string;
  readonly answers: readonly HrAnswer[];
}
export interface HrAnswer {
  readonly text: string;
  /** The mood this answer works on. */
  readonly pleases: Mood;
  readonly happy: string;
  readonly unhappy: string;
}

/** Turns three jokes into a question, so that every mood has exactly one good answer. */
function hr(
  question: string,
  jokes: Record<Mood, readonly [text: string, happy: string, unhappy: string]>,
): HrQuestion {
  const answers = MOODS.map((mood) => {
    const [text, happy, unhappy] = jokes[mood];
    return { text, pleases: mood, happy, unhappy };
  });
  return { question, answers };
}

export const HR_QUESTIONS: readonly HrQuestion[] = [
  hr('Where do you see yourself in five minutes?', {
    corporate: ['Leveraging this chair to scale upwards.', 'Upwards! I have goosebumps!', 'Did a brochure just speak?'],
    bored: ['Carried out by a crowd. Everyone crying.', 'WHO is crying? Tell me everything.', 'Please cry outside. The carpet is new.'],
    suspicious: ['In the canteen line, refreshing my email.', 'Honest. I will be right behind you.', 'That is not on our roadmap.'],
  }),
  hr('Why should we hire you?', {
    corporate: ['I bring synergy to your synergy.', 'Synergy SQUARED! Write that down!', 'I understood none of those words.'],
    bored: ['To defeat my rival. It began in 2nd year.', 'What happened in 2nd year?!', 'HR does not do gossip. Today.'],
    suspicious: ['You have free snacks. I saw them.', 'Finally, someone with a real motive.', 'Those snacks are a strategic asset.'],
  }),
  hr('If you were a samosa, what would be inside?', {
    corporate: ['Scalable potato and cross-functional peas.', 'The peas are ALIGNED! I can feel it!', 'Do not bring peas into this.'],
    bored: ['Nothing. Someone stole my filling. I know who.', 'NAME. THEM.', 'That is a matter for the police.'],
    suspicious: ['Potato. It is always potato.', 'It IS always potato. I trust you.', 'No vision. No chutney.'],
  }),
  hr('What is your biggest weakness?', {
    corporate: ['I over-deliver on my deliverables.', 'Deliver me MORE of that!', 'You practised that in a mirror.'],
    bored: ['Love. It ruined me. Also, stairs.', 'Which one hurt more?', 'We are on the fourth floor. Goodbye.'],
    suspicious: ['Waking up. And everything after that.', 'Same. Do not tell my manager.', 'We open at nine, you know.'],
  }),
  hr('How many chairs are in this room?', {
    corporate: ['Enough to seat a growth mindset.', 'The mindset may sit down!', 'I asked for a number.'],
    bored: ['One fewer than before. Do not turn around.', 'I TURNED AROUND. Best day ever.', 'Stop scaring the interns.'],
    suspicious: ['I was too nervous to count.', 'So was I. Nobody has ever known.', 'Counting is our core business.'],
  }),
  hr('Your friend has a better CGPA. Comment?', {
    corporate: ['I am CGPA-agnostic and outcome-driven.', 'Agnostic! Driven! I am clapping inside!', 'So it is low.'],
    bored: ['EX-friend. Since the lab file betrayal.', 'Whose lab file? WHOSE?', 'Keep that lab file out of my office.'],
    suspicious: ['Yes. I copied from them. They are great.', 'You even chose well. Good judgement.', 'We say "collaborated" here.'],
  }),
  hr('Can you work on weekends?', {
    corporate: ['I do not see days. I see opportunities.', 'That is on my MUG! The same line!', 'Please see a calendar.'],
    bored: ['My weekend left me in March. No goodbye.', 'And you never moved on? Go on...', 'We have a form for that.'],
    suspicious: ['No. But I will say yes if you ask again.', 'That is how I got this job.', 'Not a team player. Noted.'],
  }),
  hr('The server is on fire. What do you do?', {
    corporate: ['Rebrand it as a warm launch.', 'WARM LAUNCH! Somebody clap!', 'The fire is real, you know.'],
    bored: ['Run in. In slow motion. No helmet.', 'With music? Please say there is music.', 'Insurance does not cover slow motion.'],
    suspicious: ['Check if it was my code. Then hide.', 'It was your code. But I respect you.', 'Hiding is not in the fire plan.'],
  }),
  hr('What salary do you expect?', {
    corporate: ['A value-based, future-ready number.', 'I have no idea what it is, but YES!', 'That is not a number.'],
    bored: ['Enough to win my bicycle back from my cousin.', 'The COUSIN! I knew it!', 'We pay in rupees, not in revenge.'],
    suspicious: ['Whatever pays for momos and WiFi.', 'That is our exact package.', 'Aim higher. Then we can say no.'],
  }),
  hr('Sell me this pen.', {
    corporate: ['It is not a pen. It is a writing solution.', 'Ink as a service! Take my money!', 'It is a pen. I am holding it.'],
    bored: ['It wrote my breakup letter. To Maths.', 'Did Maths write back?', 'Then I would like another pen.'],
    suspicious: ['It is my pen. You borrowed it at the door.', '...I did. You are good.', 'Finders keepers. Company policy.'],
  }),
  hr('Do you have any questions for us?', {
    corporate: ['How do you stay so disruptive?', 'We move the chairs every Monday!', 'Are you making fun of us?'],
    bored: ['Why did the last person REALLY leave?', 'Sit closer. It began with a stapler...', 'We do not talk about the stapler.'],
    suspicious: ['Where is the washroom? I came at 9.', 'Left, then left again. You are brave.', 'This interview has no breaks.'],
  }),
];

/** Said when the player gives no answer in time. */
export const NO_ANSWER = [
  'Hello? Is this a freeze or a strategy?',
  'Silence. My least favourite language.',
  'I have aged. You have not answered.',
];

/** Round 2. */
export const TOPICS = [
  'Is 8 AM a real time?',
  'Should chai be a core subject?',
  'Who finished the Maggi?',
  'Is "five minutes" a promise?',
  'Can a group project have a group?',
];

export const SPEAKERS = [
  { name: 'The Shouter', shouts: ['LOUDER!', 'NO, ME!', 'LISTEN!'] },
  { name: 'Mr. Basically', shouts: ['Basically...', 'Basically yes', 'Basically, no.'] },
  { name: 'Data Didi', shouts: ['94% agree!', 'Source: me!', 'See my graph!'] },
  { name: 'Future CEO', shouts: ['Synergy!', 'My startup...', 'Let us pivot!'] },
] as const;

/** One for each point the player makes. */
export const POINTS = [
  'I agree with the silence.',
  'Can we have chai?',
  'As nobody said...',
  'In conclusion: me!',
];
