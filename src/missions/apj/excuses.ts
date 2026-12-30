import { END_SEM_ROOM, LAB, VIVA_ROOM } from './building';

interface Story {
  readonly question: string;
  readonly good: string;
  readonly bad: readonly [string, string];
}

const STORIES: Readonly<Record<number, Story>> = {
  1: {
    question: '“Where are you going? We just started solving for x.”',
    good: 'My minus sign went missing. I’m checking the board.',
    bad: ['I found x, sir. I’m leaving it some privacy.', 'I’m trying to reconnect to the lab server.'],
  },
  [LAB]: {
    question: '“Why are you away from your terminal?”',
    good: 'My screen froze. I’m checking the network cable.',
    bad: ['I’m downloading more RAM.', 'I’m looking for the determinant.'],
  },
  [VIVA_ROOM]: {
    question: '“Whose turn is it for the viva?”',
    good: 'I’m next, sir. I came to check the roll list.',
    bad: ['My partner did the talking part of the project.', 'I was told this was an open-mic night.'],
  },
  [END_SEM_ROOM]: {
    question: '“Why are you up during the exam?”',
    good: 'I raised my hand for a supplementary sheet.',
    bad: ['I need to consult my emotional support topper.', 'My answers are still on the bus.'],
  },
};
const OTHER_ROOMS: Story = {
  question: '“You’re not in this section. Why are you here?”',
  good: 'I’m returning a borrowed notebook.',
  bad: ['I’m the external examiner.', 'I heard the chai is free.'],
};

export interface Excuse {
  readonly askedBy: string;
  readonly question: string;
  readonly choices: readonly string[];
  readonly good: number;
}

export function excuseFor(room: number, askedBy: string, random: () => number): Excuse {
  const { question, good, bad } = STORIES[room] ?? OTHER_ROOMS;
  const place = Math.min(2, Math.floor(random() * 3));
  const choices: string[] = [...bad];
  choices.splice(place, 0, good);
  return { askedBy, question, choices, good: place };
}
