import type { MissionInfo, MissionResult } from './mission';

/** Turns the Mission folders Vite found into a checked list, or explains what is wrong. */
export function readMissions(files: Record<string, unknown>): MissionInfo[] {
  const problems: string[] = [];
  const missions: MissionInfo[] = [];

  for (const [path, file] of Object.entries(files)) {
    const folder = path.split('/').at(-2) ?? path;
    const info = (file as { default?: unknown }).default;
    const found = findProblems(folder, info);
    if (found.length > 0) problems.push(...found.map((problem) => `${folder}: ${problem}`));
    else missions.push(info as MissionInfo);
  }

  if (problems.length > 0) {
    throw new Error(`Some Missions need fixing:\n${problems.join('\n')}`);
  }
  return missions;
}

function findProblems(folder: string, info: unknown): string[] {
  if (typeof info !== 'object' || info === null) {
    return ['index.ts must "export default" its details'];
  }

  const { id, name, status, howToPlay, demoStage, card, titles, scene } =
    info as Partial<MissionInfo>;
  const problems: string[] = [];
  const needText = (label: string, value: unknown) => {
    if (typeof value !== 'string' || value.trim() === '') problems.push(`${label} is missing`);
  };

  if (id !== folder) problems.push(`id must be "${folder}", the same as its folder`);
  needText('name', name);
  needText('howToPlay', howToPlay);
  if (status !== 'playable' && status !== 'teaser') {
    problems.push('status must be "playable" or "teaser"');
  }
  if (demoStage !== 1 && demoStage !== 2 && demoStage !== 3) {
    problems.push('demoStage must be 1, 2 or 3');
  }
  needText('card.name', card?.name);
  needText('card.line', card?.line);
  needText('card.image', card?.image);
  const artFolder = `assets/missions/${folder}/`;
  if (card?.image && !card.image.startsWith(artFolder)) {
    problems.push(`card.image must start with "${artFolder}"`);
  }
  const titleList = Object.entries(titles ?? {});
  if (titleList.length === 0) problems.push('titles needs at least one Title');
  for (const [titleId, text] of titleList) needText(`titles.${titleId}`, text);
  if (typeof scene !== 'function') problems.push('scene must be your scene class');

  return problems;
}

/** A Mission's result, checked and ready to show. */
export interface FinishedMission {
  outcome: MissionResult['outcome'];
  score: number;
  /** Missing if the Mission used a Title that doesn't exist. */
  titleId?: string;
  title: string;
  reason: string;
}

/** One attempt at a Mission. Only the first finish counts. */
export class MissionRun {
  #finished = false;

  constructor(
    private readonly mission: MissionInfo,
    private readonly onFinish: (result: FinishedMission) => void,
  ) {}

  finish({ outcome, score, titleId, reason }: MissionResult): void {
    if (this.#finished) return;
    this.#finished = true;

    const title = this.mission.titles[titleId];
    if (title === undefined) {
      console.error(`${this.mission.id}: finish() used the unknown titleId "${titleId}"`);
    }

    this.onFinish({
      outcome,
      score: Number.isNaN(score) ? 0 : Math.round(Math.min(1000, Math.max(0, score))),
      titleId: title === undefined ? undefined : titleId,
      title: title ?? 'Untitled Student',
      reason,
    });
  }
}
