/** Every scene is drawn at this size, then scaled to fit the player's screen. */
export const SCREEN = { width: 960, height: 540 } as const;

/** x and y are the centre. */
export interface ButtonSpot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where the words start on screens with the campus behind them. */
export const LEFT = 54;
/** The buttons of those screens are always in the same two places. */
export const MAIN_BUTTON: ButtonSpot = { x: 159, y: 474, width: 210, height: 56 };
export const OTHER_BUTTON: ButtonSpot = { x: 353, y: 474, width: 150, height: 56 };

/** The row of labels and buttons along the top of the Hub. */
export const HUB_BAR = { top: 10, height: 46, bottom: 60 } as const;
export const CARDS_BUTTON: ButtonSpot = { x: 713, y: 33, width: 150, height: HUB_BAR.height };
export const PLAYER_BUTTON: ButtonSpot = { x: 873, y: 33, width: 150, height: HUB_BAR.height };
