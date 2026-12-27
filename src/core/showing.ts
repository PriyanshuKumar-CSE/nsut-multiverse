import type Phaser from 'phaser';

/** Writes what is on screen to the page, so the browser tests can see it. */
export function showing(
  scene: Phaser.Scene,
  details: {
    scene?: string;
    stage?: string;
    outcome?: string;
    aura?: string;
    attendance?: string;
    nickname?: string;
    avatar?: string;
    event?: string;
  },
): void {
  const page = scene.game.canvas.parentElement;
  if (page) Object.assign(page.dataset, details);
}
