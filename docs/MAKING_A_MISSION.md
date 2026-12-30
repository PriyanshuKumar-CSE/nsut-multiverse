# Making a Mission

Copy the sample, then replace its game with yours. Your brief and the full rules are in the [team plan](TEAM_PLAN.md), sections 4 and 5.

These examples use the Canteen. Swap in your own folder name from section 2 of the team plan.

## 1. Copy the sample

```bash
git switch main
git pull
git switch -c mission/canteen
cp -r src/missions/sample src/missions/canteen
mkdir -p public/assets/missions/canteen
cp public/assets/missions/sample/card.svg public/assets/missions/canteen/
```

If you already have a `logic.ts`, don't copy the whole folder. Copy only `index.ts`, `scene.ts` and `CREDITS.md` into yours. Then, in `scene.ts`, replace the sample's imports and gameplay with your own before you run the game, because they use the sample's rules.

## 2. Fill in `index.ts`

Change every detail to match your brief. `id` must be the same as your folder name. Your card picture should be square. Keep the card's `line` under 45 characters and each Title under 28, so they fit on screen. List your best Title first, because graduation shows the player's best ones. Rename `SampleScene` to something like `CanteenScene`, here and in `scene.ts`.

Run `npm run dev` and open the link it prints. Your Mission is already behind its Portal in the Hub, because the game finds folders by itself.

**To skip the walk,** add `?mission=canteen` to the end of the link, then choose **Play**. Use `?mission=sample` to see the sample.

## 3. Write the rules in `logic.ts`

Keep Phaser out of this file. It should only answer questions like "is the player still alive?" and "what is the score?". Write its tests in `logic.test.ts` and run `npm test`.

## 4. Build the game in `scene.ts`

| Use this | When |
|---|---|
| `create()` | To set everything up. It runs again on every retry, so give every variable its starting value here |
| `this.startStage` | To know which stage to begin with |
| `this.stageStarted(2)` | As each stage begins, including the first |
| `this.isDemo` | If true, finish after that one stage |
| `this.setPlayer(sprite)` | If your Mission has a player character. Call it again if you replace the sprite |
| `this.finish({ ... })` | Once, when the player wins or loses |

The game shows your instructions before the Mission and the result screen after it, so don't build those. It also adds up Aura and saves Cards and Titles.

**Don't write a `constructor`.** Your Mission doesn't need one.

**For timers,** use `this.time`, or the `delta` given to `update()`. Never use `setTimeout`, `Date.now()`, `this.time.now` or the `time` given to `update()`, because they keep counting while the Mission is paused.

**For keys,** use `this.input.keyboard?.addKey('SPACE').on('down', ...)`, and add a touch control that does the same thing.

**For walking,** use the shared controls. They handle arrow keys, WASD and an on-screen thumbstick:

```ts
import { addMovement } from '../../core/movement';

// with your other variables, inside the class
private direction!: () => Phaser.Math.Vector2;

// in create()
this.direction = addMovement(this);

// in update()
const { x, y } = this.direction(); // each from -1 to 1
this.player.setVelocity(x * 200, y * 200);
```

Make the player with `this.physics.add.sprite(...)`. Phaser's Arcade Physics is already switched on. The player can hold the thumbstick and press one of your buttons at the same time, as long as the button uses `setInteractive()`.

**For the game's look,** you can use the same fonts, colours and buttons as the menus. This is optional: your Dimension can look however you like. Using them for scores, timers and buttons helps it feel like one game.

```ts
import { COLOURS } from '../../core/look';
import { addText } from '../../core/text';
import { Button } from '../../core/button';

// in create()
this.scoreText = addText(this, 20, 16, 'Samosas: 0', { size: 24, colour: COLOURS.yellow });
addText(this, 20, 60, 'LUNCH RUSH', { size: 48, isHeading: true }); // big, heavy and slanted
new Button(this, {
  x: 840, y: 480, width: 180, height: 56,
  label: 'Eat',
  isMain: true, // yellow. Leave it out for a dark button
  onPress: () => this.eat(),
});
```

- `COLOURS` has `deep`, `panel`, `quiet`, `cream`, `faded`, `yellow`, `mint`, `coral` and `sign`. Its comments in `src/core/look.ts` say what each is for.
- `addText` can also wrap long text (`wrap: 400`) or shrink it to fit (`fit: 200`). `addCentredText` centres a line across the screen.
- For your own `this.add.text(...)`, use `fontFamily: FONTS.body` or `FONTS.heading`, also from `core/look`.
- A `Button` works by mouse and touch. Add a key that does the same thing.

**For art,** load files in `preload()` with a path like `assets/missions/canteen/samosa.png`. Don't start the path with `/`, or it will break on the live site. Start each name with your folder, such as `this.load.image('canteen-samosa', ...)`, so it can't clash with someone else's.

**For sound,** load and play it as usual. The core stops all sound when you call `finish()`.

## 5. Try the Random Events

A Surprise Quiz, Potato Mode or an Attendance Police raid may interrupt your Mission. The core runs them, so you don't build anything. Just check that your Mission copes. Add one of these to your link to make it happen after 2 seconds:

- `?mission=canteen&event=quiz`
- `?mission=canteen&event=raid`
- `?mission=canteen&event=potato`
- `?mission=canteen&event=none` for no interruptions

After a quiz or raid, everything should carry on exactly where it was. In Potato Mode, your player should become a potato. If the potato appears in the corner instead, you haven't called `this.setPlayer(sprite)`.

If your Mission needs typing, add your text box straight to `document.body`, so the core can hide it during a quiz or raid. Remove it as soon as the player has finished typing, and when your scene shuts down.

Held keys and fingers are let go when the Mission pauses. For keys, use `addKey` as shown above. If you use holding, listen for `this.input.on('pointerup', ...)`, not `pointerup` on one object.

## 6. Try Demo Mode

Judges see only your demo stage. Open `?mission=canteen&demo` and check that:

- your Mission starts at the `demoStage` you set in `index.ts`
- it ends with a win or a loss after that one stage (the browser console shows an error if another stage starts)
- it copes with Random Events: press **Shift+P** for Potato Mode, **Shift+Q** for a quiz and **Shift+R** for a raid

The demo runs with the internet switched off, so keep everything your Mission loads in your assets folder. Don't load anything from another website.

Nothing you do in Demo Mode is saved.

## 7. Check it and send it

```bash
npm run check
```

Then open a pull request, as shown in the [README](../README.md#send-your-work). Send your first one early, even with only stage 1 working.

## If something goes wrong

| Problem | Fix |
|---|---|
| "Some Missions need fixing" | The message lists what is wrong in `index.ts` |
| Blank screen | Open the browser console (F12) and read the first red line |
| The title says "Untitled Student" | The `titleId` in `finish()` isn't in your `titles` |
| It works once but not on Retry | A variable isn't reset in `create()` |

The sample lasts under 30 seconds to keep it simple. Yours should last 100–150 seconds.
