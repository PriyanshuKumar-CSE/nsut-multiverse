# NSUT: The Multiverse (Brainrot Edition) – Team Plan

**Final submission: 9 January 2027. New Missions close on the night of 4 January.**

We are building a funny 2D browser game about NSUT life. You walk around a virtual campus, enter one of nine Portals, and play a short, ridiculous Mission inside.

**If you own a Mission, read these three parts:** [How we work](#3-how-we-work), [Mission rules](#4-mission-rules), and your own brief in [section 5](#5-mission-briefs). Words like Hub, Dimension and Aura are defined in [GLOSSARY.md](../GLOSSARY.md).

### Links

| What | Where |
|---|---|
| Play the game | https://priyanshukumar-cse.github.io/nsut-multiverse/ |
| Code | https://github.com/PriyanshuKumar-CSE/nsut-multiverse |
| Set up your laptop and send your work | [README](../README.md) |
| Build your Mission, step by step | [Making a Mission](MAKING_A_MISSION.md) |

### Where we are (28 December)

**The core is ready, so you can build your whole Mission now.** The Hub, all nine Portals, Aura, Cards, Titles, saving, Random Events, the Final Portal, graduation and Demo Mode all work on the live site. There is also a small sample Mission to copy.

**Still to come:** all nine Missions and the online leaderboard. Until your Mission merges, its Portal shows an "Under Construction" screen.

### Start here

1. Set up your laptop with the [README](../README.md).
2. Play the sample: run `npm run dev`, open the link it prints and add `?mission=sample` to the end.
3. Read your brief in [section 5](#5-mission-briefs).
4. Follow [Making a Mission](MAKING_A_MISSION.md).
5. Open a pull request as soon as stage 1 works.

---

## 1. The game

1. The player enters a nickname, picks an Avatar and an optional branch. There is no login.
2. They walk around the **Hub**, a small NSUT-inspired map with nine **Portals**. All nine are open from the start.
3. Each Portal leads to one **Dimension** with one **Signature Mission**.
4. Winning gives Aura, a Character Card and a Title. Losing costs Aura but still gives a funny Title. Retries are unlimited.
5. Winning 75% of the playable Dimensions opens the **Final Portal** and a short graduation scene. With all nine playable, that means 7 wins.

**The joke is always the situation, never a person.** All characters are invented. Do not use real professors, students or society names, or anyone's photo. The official NSUT logo may be used.

**Avatars:** Night Owl, Procrastinator, Coder, Artist, Athlete, Social Butterfly. They only change how you look.

### Scoring

These are starting values. The core lead may adjust them after playtesting.

| Event | Aura |
|---|---|
| First win of a Mission | +500 |
| Winning it again | +100 |
| Losing a Mission | −300 |
| Surprise Quiz, right / wrong | +50 / −50 |
| Escaping / failing an Attendance Police raid | +50 / −100 |

Aura can go below zero.

### Random Events

The core runs these, so Mission owners do not build them. At most one happens per Mission, never in stage 3, and the Mission is paused during a quiz or raid. In Demo Mode, the presenter decides instead (section 6).

- **Surprise Quiz:** one silly question, three answers, five seconds.
- **Potato Mode:** the player turns into a potato for ten seconds, or until stage 3 starts. Nothing else changes.
- **Attendance Police raid:** tap "Present, sir!" five times in three seconds.

### Not in this version

GPS, live multiplayer, Branch Wars, trading, levels, XP and card rarity. Please don't add them.

---

## 2. Who does what

Fill in the names. If there are fewer owners than Missions, take them from the top of the list.

| Priority | Work | Folder name | Owner |
|---|---|---|---|
| – | **Core lead:** Hub, Portals, Aura, saving, result screen, Random Events, Demo Mode, leaderboard, all merges | `core` | |
| – | **Art approver:** picks the shared art pack and approves all art | – | |
| 1 | End Sems: Eyes on the Paper | `end-sems` | |
| 2 | APJ: Which APJ? | `apj` | |
| 3 | DoD: Draw to Survive | `dod` | |
| 4 | Canteen: The Last Samosa | `canteen` | |
| 5 | TnP: Placement Day | `tnp` | |
| 6 | Blocks: Escape the Attendance Police | `blocks` | |
| 7 | Society: The Deadline Is Tomorrow | `society` | |
| 8 | Hostel: Maggi at 2 AM | `hostel` | |
| 9 | Ground: Match Day | `ground` | |

### Dates

| When | What |
|---|---|
| Done | The shared core and one sample Mission. |
| Now until 4 Jan, night | Build Missions. Open your first pull request early. |
| 5–8 Jan | Fixes, playtesting, Demo Mode and demo practice only. No new Missions. |
| 9 Jan | Final submission. |

**Cut rule:** a Mission that can't be played from start to finish on the night of 4 January shows a funny "Under Construction" screen instead. The leaderboard is built last and follows the same rule: if it isn't ready, we show scores saved on the device.

**Start with `logic.ts`.** It holds the rules of your Mission and needs no art or Phaser, so you can write and test it on day one.

---

## 3. How we work

**Tech:** Phaser **3** (not 4), TypeScript, Vite, and Vitest for tests. The game is hosted free on GitHub Pages from a public repo.

1. **Never push to `main`.** GitHub will block it.
2. Make a branch named after your folder, such as `mission/canteen`.
3. **Only change your own two folders:**
   - `src/missions/<folder>/` for code
   - `public/assets/missions/<folder>/` for art and sound
4. Need a change in the core or a new package? Ask the core lead. Don't edit it yourself.
5. Run `npm run check`, then open a pull request.
6. It merges when the automatic checks pass and the core lead approves. The live site then updates by itself in about five minutes.

**Open your first pull request early, even with only stage 1 working.** One person reviews everything, so nine finished Missions arriving on the night of 4 January will not all get in.

**Never commit passwords or secret keys.** The repo is public.

### Links for testing

Add one of these to the end of your game link, then choose **Play**. Swap `canteen` for your folder name.

| Add this | What it does |
|---|---|
| `?mission=canteen` | Skips the Hub and opens your Mission |
| `?mission=canteen&event=quiz` | Starts a Surprise Quiz after 2 seconds |
| `?mission=canteen&event=raid` | Starts an Attendance Police raid after 2 seconds |
| `?mission=canteen&event=potato` | Starts Potato Mode after 2 seconds |
| `?mission=canteen&event=none` | Turns Random Events off |
| `?mission=canteen&demo` | Plays only your demo stage, as judges will see it |

**To test on your phone,** connect it to the same Wi-Fi as your laptop, run `npm run dev` and open the "Network" link it prints.

### What the automatic checks look for

- your folder has the right name and all the required files
- your `index.ts` details are filled in
- your art and sound files exist, and nothing comes from another website
- all the code compiles, all the tests pass and the game still starts

They can't tell whether your Mission is fun, fair or finished. Play it yourself, with a keyboard and on a phone.

### Art

- Use the shared art pack first. Make custom art only for your main character and NSUT landmarks.
- Start with plain coloured rectangles. Fun first, art second.
- Only use art, fonts and sounds that are free to reuse, and list each source in `CREDITS.md` in your code folder.
- The art approver checks everything before it merges, so the game looks like one game.

---

## 4. Mission rules

Every Mission must:

- [ ] last **100–150 seconds** when won, split into **three stages** that get harder
- [ ] make sense to a new player within **10 seconds**
- [ ] work fully with **keyboard** and with **touch**
- [ ] fit a **960 × 540** landscape screen, with buttons at least 48 px tall
- [ ] always end in a win or a loss, and never get stuck
- [ ] restart cleanly from stage 1, ten times in a row
- [ ] name one stage that works alone in about 30 seconds, for **Demo Mode**
- [ ] use text or shapes as well as colour for anything important
- [ ] keep all its art, sound and data in your assets folder, because the demo runs without the internet
- [ ] carry on correctly after each Random Event

**Sizes that fit the screen:** a square card picture, a card `line` under 45 characters and Titles under 28 characters. List your best Title first, because graduation shows the player's best ones.

### Files in your folder

```text
src/missions/canteen/
  index.ts        name, instructions, card, titles (required)
  scene.ts        drawing, input, sound (required)
  logic.ts        rules and scoring, with no Phaser code (required)
  logic.test.ts   tests for logic.ts (required)
  CREDITS.md      sources of any art or sound you added
```

The core finds your folder automatically. There is no shared list to edit, so there are no merge conflicts.

### How your Mission plugs in

The core provides these types. [Making a Mission](MAKING_A_MISSION.md) explains how to use each one.

```ts
// src/core/mission.ts (don't edit)
export interface MissionInfo {
  id: string;                      // same as your folder name
  name: string;                    // "The Last Samosa"
  status: 'playable' | 'teaser';   // the core lead sets this at the cut
  howToPlay: string;               // one or two short sentences
  demoStage: 1 | 2 | 3;            // the stage used in Demo Mode
  card: { name: string; line: string; image: string };
  titles: Record<string, string>;  // title id -> text shown to the player
  scene: new () => MissionScene;
}

export interface MissionResult {
  outcome: 'win' | 'lose';
  score: number;                   // 0 to 1000
  titleId: string;                 // a key from your titles
  reason: string;                  // funny cause of victory or failure
}

export abstract class MissionScene extends Phaser.Scene {
  protected startStage: 1 | 2 | 3; // 1 normally, demoStage in Demo Mode
  protected isDemo: boolean;       // if true, finish after that one stage
  protected setPlayer(sprite: Phaser.GameObjects.Sprite): void; // for Potato Mode
  protected stageStarted(stage: 1 | 2 | 3): void;  // call as each stage begins
  protected finish(result: MissionResult): void;   // call once, at the end
}
```

- **Use `this.time` for timers**, not `setTimeout` or `Date.now()`. Otherwise your timer keeps running while a Random Event has the Mission paused.
- Don't change Aura, save data, show a result screen or start another scene. Call `finish()` and the core does the rest.
- If your Mission has no player character, skip `setPlayer`. The core shows a potato in the corner instead.

### Tests you must write

Put your rules in `logic.ts` so they can be tested without opening the game. At minimum, test:

1. a perfect run wins
2. doing nothing loses
3. each stage's exact pass and fail limits
4. winning and running out of time at the same moment counts as a **win**
5. the score always stays between 0 and 1000

### Prompt to start your AI tool

> Read `docs/TEAM_PLAN.md` and `GLOSSARY.md`. I own the **[name]** Mission. Build only that Mission, following sections 3 and 4 and its brief in section 5. Use Phaser 3 and TypeScript. Only create or change files in `src/missions/[folder]/` and `public/assets/missions/[folder]/`. Start with `logic.ts` and its tests. Then build stage 1 with plain rectangles and stop so I can play it.

Play every stage yourself before asking for the next one.

---

## 5. Mission briefs

The numbers are starting points, so change them if your Mission is too easy, too hard or boring. Keep the main idea and the three stages. **Jokes are placeholders: if you know a better NSUT inside joke, use it.**

### 5.1 End Sems – Eyes on the Paper

**Idea:** Peek at the answers while the invigilator looks away. Then the Question Paper starts talking back.

**Controls:** Hold Space or hold your desk to peek. In stage 3, press 1/2/3 or tap an answer.

| Stage | Time | What happens |
|---|---|---|
| 1 | 40 s | Fill 2 answer boxes. Each needs 3 seconds of peeking in total. One invigilator walks a simple route. |
| 2 | 45 s | Fill 2 more. The invigilator sometimes turns back, with a raised eyebrow 0.6 s before. |
| 3, boss | 45 s | The Question Paper asks 5 absurd questions. Get 3 right. |

- **Vision:** draw the invigilator's view as a striped cone. Peeking inside it for 0.4 s gives a warning and empties the current box.
- **Lose if:** you get 3 warnings, run out of time, or get fewer than 3 boss questions right.
- **Score:** start at 1000. Lose 150 per warning and 100 per wrong boss answer.
- **Card:** The Question Paper, "I was set by someone who hates you."
- **Titles:** Last-Minute Legend (win), Professional Guess Master (lost to boss), Academically Humbled (caught).
- **Demo stage:** 1
- **Also test:** the cone's edge, and that holding the button after a warning doesn't start a new peek.

### 5.2 APJ – Chit Happens

**Idea:** you're a fresher, and your class rep has hidden four chits in the APJ building. Steal them all without being caught, then catch the last bus.

**Controls:** arrow keys or WASD, or an on-screen thumbstick. Everything else has a button and a key: use a door or item (E), sit down to hide (F), throw a paper plane (Space), open the map (M), and answer a lecturer (1, 2 or 3).

| Stage | Chits | What happens |
|---|---|---|
| 1 | APJ 1 and 10 | Guards patrol the corridors. A Professor watches each room, and APJ 10 also has CCTV. |
| 2 | APJ 7 | Two Examiners watch one room. |
| 3 | APJ 11 | The lights go out now and then, and nobody can see. Then run to the bus. |

- **Clock:** one clock of 150 s runs through all three stages. The demo has 45 s and starts near APJ 7. The clock stops while the map or a lecturer's question is open.
- **Building:** APJ 1 to 11 are joined by corridors, side passages and five staircases. The other seven rooms have chai, which gives 8 more seconds and a paper plane. A room with a chit stays shut until its stage.
- **Being seen:** guards, lecturers and CCTV have sight cones, which stop at furniture. The red bar fills while someone sees you.
- **Hiding:** sit on an empty seat, or throw a plane so everyone but the CCTV looks away.
- **Excuses:** a lecturer who catches you asks a question. A good answer works once in each room, and only below 60% doubt.
- **Lose if:** guards catch you 3 times, you get 3 strikes in classrooms, or time runs out.
- **Score:** 700 for winning, plus up to 200 for time left and up to 100 for having no strikes. A loss gives 125 for each chit.
- **Card:** The Lost Fresher, "Bhaiya, APJ 7 kahan hai?"
- **Titles:** Human Google Maps (win), Caught in 4K (caught 3 times), Certified Lost Fresher (other losses).
- **Demo stage:** 2
- **Also test:** every chit, chai and the bus can always be reached, and a full run can be won.

### 5.3 DoD – Draw to Survive

**Idea:** Draw anything to escape a design disaster. The game works out what you drew, and it comes to life.

**Controls:** Draw with a mouse or finger. Buttons for Clear, Done, Yes and No.

| Stage | Time | Disaster |
|---|---|---|
| 1 | 40 s | The studio is locked and your model is inside. |
| 2 | 40 s | The projector dies during your presentation. |
| 3, boss | 45 s | Your model breaks in front of the jury. |

**How each stage works:** draw within the ink limit → the game asks "You drew a ladder, right?" → Yes plays the result. No shows its next 4 guesses and a searchable list. You get 3 drawings per stage. The timer pauses while the game is recognising or asking.

**Recognition:** use DoodleNet, which runs on the player's own device and knows 345 objects. Copy its [model files](https://github.com/yining1023/doodleNet/tree/master/model-tfjs) into your assets folder so the game doesn't depend on another website. Credit DoodleNet and Google's Quick, Draw! dataset in `CREDITS.md`. Ask the core lead to add `@tensorflow/tfjs`. If the model fails to load, go straight to the searchable list.

**The rules decide the result, not the AI.** Give objects traits, then match traits to results:

| Trait | Example DoodleNet names | Studio door | Projector | Jury |
|---|---|---|---|---|
| opens | `key` | Opens. Boring, but works | – | – |
| breaks | `hammer`, `axe`, `saw` | Breaks. Security appears | Makes it worse | "Bold. Destructive. We love it." |
| climbs | `ladder`, `stairs` | In through the window | – | – |
| edible | `pizza`, `donut`, `cake`, `triangle` | Guard is bribed | Audience forgets | Jury is bribed |
| lights | `flashlight`, `candle`, `light_bulb` | – | Shadow-puppet show | – |
| loud | `megaphone`, `trumpet` | Someone opens it to complain | You shout the slides | You shout your concept |
| fixes | `bandage`, `paper_clip`, `nail` | – | Holds for now | Model survives |
| arty | `paintbrush`, `picture_frame`, `camera` | – | You draw the slides | "It's a statement." |

DoodleNet doesn't know samosas, so **a triangle is a samosa**. A dash, or any object without a trait, gives a funny failure.

- **Lose if:** you use all 3 drawings, or time runs out.
- **Score:** 400 for winning, plus up to 200 per stage for unused ink.
- **Card:** The Final Jury, "But what is the *concept*?"
- **Titles:** It's Called Design (win), Abstract Artist (3 failed drawings in one stage), Submitted at 11:59 (out of time).
- **Demo stage:** 1
- **Privacy:** never save or upload drawings.
- **Also test:** all 345 names give some result, and every stage can be won in at least 5 ways.

### 5.4 Canteen – The Last Samosa

**Idea:** Survive the lunch rush behind the counter, then fight everyone for the last samosa.

**Controls:** Tap or click. Keys 1–3 choose a customer, Q/W/E/R/A/S/D use a station, and Space serves or grabs.

| Stage | Time | What happens |
|---|---|---|
| 1 | 62 s | Serve 9 trays with one item each. A customer comes every 6 s and waits 24 s. |
| 2 | 78 s | Serve 8 trays with two items each. A customer comes every 8 s and waits 30 s. |
| 3, boss | 35 s | One samosa left. A marker slides across a bar; press while it's in the green zone. Do it 6 times before the crowd gets there. |

- **Stations:** chai and cold coffee take 3 s, maggi and bread pakora take 4 s, momos take 5 s, and biscuits and patties are instant. Stations can run at the same time.
- **Customers:** two are there at the start and the rest arrive one at a time, so even a very fast player needs about 100 seconds to win.
- **Wrong order:** serving wrong food empties that tray while its timer keeps running. Serving a tray that isn't full yet does nothing.
- **A missed grab:** freezes the marker for 0.7 s and takes 1.5 s off the clock, so pressing all the time loses.
- **Lose if:** 3 customers leave hungry, you miss the serving target, or the crowd gets the samosa.
- **Score:** start at 1000. Lose 150 per customer who leaves, 75 per wrong tray and 50 per missed grab.
- **Card:** The Chai Oracle, "Your future is... two minutes away."
- **Titles:** Samosa Supremacy (win), Bro Came Late (lost the samosa), Khulle Nahi Hain (lost in the rush).
- **Demo stage:** 3
- **Also test:** switching tickets never sends food to the wrong tray.

### 5.5 TnP – Placement Day

**Idea:** one job, three rounds, and a real office to cross between them. Be there when your name is called.

**Controls:** arrow keys or WASD, or an on-screen thumbstick. Enter a round, take the ID card or drink chai (Space or the button). 1/2/3 or tap to answer. Space or tap to speak in the group discussion.

| Stage | Name called at | What happens |
|---|---|---|
| 1 | 32 s | Go up to the clerk for your ID card and come back down. **Resume round** in cubicle 2: 2 questions about things you clearly made up. |
| 2 | 63 s | Walk to the conference room. **Group discussion:** everyone talks at once. Speak only in the gaps, and make 3 points. |
| 3, boss | 92 s | Walk to the corner office. **HR round:** 3 absurd questions, and the HR's mood changes which answer works. |

- **The office, ground floor:** interview cubicles on both sides of the entrance. Then Office 1 (Placements) and Office 2 (Coordinator) on the left, and the stairs on the right. At the end, the corner office on the left and the conference room on the right.
- **The office, first floor:** staff cabins on the left, a big empty room opposite, and the ID card clerk straight ahead.
- **Names:** invented people and room titles only. Never use a real staff member, student or company.
- **Confidence:** starts at 3 and carries through all stages. A bad answer, interrupting someone, or missing your call costs 1.
- **Chai:** in the big empty room. It gives back 1 Confidence, never above 3. One glass a day, and the stall closes before the last round.
- **People in the corridors:** step into their circle and they talk for 3 seconds. There is always a way around, and the arrows show it.
- **Finding the way:** arrows on the floor, a small map, and a sign that points at the next place.
- **Length:** a round can't start before its call, so rushing never wins in under 100 seconds. The last calls are at 42, 76 and 116 seconds, so no win is over 150. After a slow round the next call waits a little, so there is time to walk.
- **Lose if:** Confidence reaches 0, you miss the last call, or you make fewer than 3 points in the discussion.
- **Every answer gets a funny reaction,** including the right ones. The jokes are in `questions.ts`, with at least 10 questions for each round, picked at random. What people in the corridors say is in `chatters.ts` and `people.ts`.
- **Score:** 400 for winning, plus 200 per Confidence left. A loss gives 100 for each stage passed.
- **Card:** The HR, "Where do you see yourself in five minutes?"
- **Titles:** Placed at Last (win), We'll Get Back to You (lost to HR), Skilled in MS Word (lost earlier).
- **Demo stage:** 3, starting just outside the corner office
- **Also test:** every place can be reached, every circle can be avoided, the arrows never lead through a wall, every question has a good answer, and none repeats in one run.

### 5.6 Blocks – Escape the Attendance Police

**Idea:** you bunked class, and the Attendance Police are searching Blocks 4, 8A and 5. Sneak up three floors to the roof.

**Controls:** arrow keys or WASD, or an on-screen thumbstick. Hide in a class, come out again, or take the key (Space or the button). Duck (C or the button).

| Stage | Bell | What happens |
|---|---|---|
| 1, Class Time | 45 s | Guards patrol with torches. Reach the stairs in Block 5. |
| 2, Fest Night | 60 s | Five fest banners to duck under. Reach the stairs in Block 4. |
| 3, Haunted | up to 70 s | Ghosts to duck under. Take the roof key from the lab in Block 5, then run to the roof stairs in Block 8A. |

- **Guards:** they chase if you walk into their torchlight, which stops at walls. Now and then one jumps out behind you: "PEECHE DEKH!!"
- **Hiding:** a teacher puts up with you for 8.5 seconds. If you are thrown out, that room stays shut.
- **Ducking:** walking into a banner or a ghost holds you for a second and the guards hear it. Guards who are chasing get stuck in them too.
- **Hearts:** you have 3 for the whole Mission. Each capture costs 1.
- **Length:** the stairs have gates that open 24, 60 and 94.5 seconds after the start, so rushing never wins in under 100 seconds. If the first floors took long, the last bell rings sooner, so no win is over 150 seconds.
- **Lose if:** you run out of hearts, or the bell rings.
- **Score:** 400 for winning, plus 200 per heart left. A loss gives 100 for each stage passed.
- **Card:** The Attendance Police, "Proxy detected." The core also uses this character for raids.
- **Titles:** Attendance Fugitive (win), Proxy Exposed (lost on the top floor), 74.9% (lost earlier).
- **Demo stage:** 3, starting at the locked roof stairs, with one guard and no gate
- **Also test:** every room and goal can be reached, every ambush can be escaped, and one mistake never costs 2 hearts.

### 5.7 Society – The Deadline Is Tomorrow

**Idea:** A "10-minute task" becomes 40 tasks and a WhatsApp group that never sleeps.

**Controls:** Tap or click. Arrow keys to select, Enter to clear.

| Stage | Time | What happens |
|---|---|---|
| 1 | 40 s | Task cards pile up. Tap to clear them. Big tasks need 3 taps. |
| 2 | 45 s | "Quick call?" pop-ups cover the screen until you close them. |
| 3, boss | 45 s | **The Unread WhatsApp Group.** Clear 30 spam messages, but don't clear anything marked IMPORTANT. |

- **Unread count:** starts at 20 and carries through all stages. New cards add 1, and clearing removes 1.
- **Clearing an IMPORTANT message:** adds 10 unread.
- **Lose if:** unread reaches 99, or you don't clear 30 in stage 3.
- **Score:** 1000 minus 10 for each unread message left at the end.
- **Card:** The Coordinator, "Guys, small update."
- **Titles:** Left the Group (win), 99+ (too many unread), Seen at 3 AM (lost to boss).
- **Demo stage:** 3
- **Also test:** unread never goes below 0, and IMPORTANT messages are marked with text, not just colour.

### 5.8 Hostel – Maggi at 2 AM

**Idea:** You're hungry, it's 2 AM, and the warden hears everything.

**Controls:** arrow keys, WASD or an on-screen thumbstick to tiptoe. Hold Space or the button to boil and to hide. Tap a mate or press 1 to 4 to share a bite.

| Stage | Time | What happens |
|---|---|---|
| 1 | 35 s | Tiptoe around the dark room for the kettle, Maggi and water, then carry them to the plug. Creaky tiles make noise. |
| 2 | 45 s | Hold to boil. A radar shows the warden in the corridor. Let go at the footsteps, or the whistle gives you away. |
| 3, boss | 54 s | Hostel mates smell it. Give each a bite before they shout, and hold to hide the kettle when the warden knocks. Last until the time is over. |

- **The room:** seen from a corner, with furniture that has height. The player is their own Avatar.
- **Noise:** runs from 0 to 100, drops when you're quiet, and carries on into the next stage. Each shout adds 34. Offering a bite where nobody is waiting adds 6.
- **Footsteps and knocks:** shown on screen as well as by sound, since many people play on mute.
- **Stage 3 gets busier:** mates turn up every 2.9 seconds at first and every 1.6 seconds at the end, and wait less and less.
- **Length:** someone who boils until the last moment still takes over 100 seconds, and the three times add up to 134.
- **Lose if:** noise reaches 100, the warden hears the whistle or sees the kettle, or time runs out in stage 1 or 2.
- **Score:** 1000 minus 5 for each point of your highest noise level. A loss scores 0.
- **Card:** The Warden, "Whose kettle is this?"
- **Titles:** 2 AM Masterchef (win), Kettle Confiscated (caught), Slept Hungry (out of time).
- **Demo stage:** 2, with water that is already warm, so it takes about 30 seconds
- **Also test:** the warden always gives at least 1 second of warning, and stopping at every footstep still wins stage 2.

### 5.9 Ground – Match Day

**Idea:** Win at cricket, football and running on the same day, on a ground everyone else is also using. Losing any sport ends the Mission. It is a remake of [NSUT Match Day](https://nsut-match-day.vercel.app/) in our own look, and the player is their Avatar.

**Controls:** left/right or A/D, and Space for the middle. Up makes the next hit a power shot. Enter closes a card. By touch, tap a side, swipe up for a power shot, and hold the buttons to steer and sprint.

| Stage | Limit | What happens |
|---|---|---|
| 1, cricket | 3 chases of 6 balls | Score 13, then 17, then 21 runs. In chase 2 a dog blocks one side, and in chase 3 a football match does. |
| 2, football | 5 penalties | Be the goalkeeper. Save 3. Each shot is faster than the last, and you get one dive for each. |
| 3, boss: track | 42 s | One lap, seen from behind the runner. Collect 15 coins. Sprinting uses energy. |

- **Cricket balls:** fast, off spin, leg spin, yorker, bouncer and swing. An arrow shows the side to hit, and a moving dot shows when.
- **Timing:** within 0.055 s gives 6, within 0.155 s gives 4, within 0.21 s gives 1, and a miss gives 0. A power shot gives 6 within 0.069 s and 4 within 0.124 s, or nothing. Hitting straight when the arrow points to a side gives less.
- **Hitting the blocked side:** gives 0 runs and a funny reaction. Animals and people are never hurt; the dog just takes the ball.
- **Track:** a coin is 10 points, and every fifth in a row is 50. Grass slows you. A society's stall costs 1.5 s and ends the row.
- **Score:** 600 for winning, plus 10 per extra run (up to 100), 50 per extra save (up to 100) and 1 per 5 track points (up to 200). Losing gives 150 per finished stage.
- **Card:** The Pitch Dog, "Fielder of the Year, four years running."
- **Titles:** Ground Ka Raja (win), Lost to a Dog (3 or more shots blocked), It Was a No Ball (other losses).
- **Demo stage:** 1, with only the first two chases
- **Also test:** a chase ends as soon as its target is reached, the side to hit is never blocked, and the exact limits of every sport.

---

## 6. The demo

**Demo Mode** is a hidden switch for judging. Each Mission plays only its demo stage, a Random Event can be triggered on cue, and Attendance starts one win short of the Final Portal.

**To switch it on,** add `?demo` to the end of the link. Refresh the page to start again for the next judge. Nothing in a demo is saved, so your real progress is safe.

| During a Mission, press | To start |
|---|---|
| Shift+P | Potato Mode |
| Shift+Q | Surprise Quiz |
| Shift+R | Attendance Police raid |

These need a keyboard, so present from a laptop. They work in any stage, as often as you like, but only once the stage has started, and one at a time. Potato Mode takes ten seconds. In a demo, Random Events never happen by themselves.

APJ already counts as won, so winning it by accident won't open the Final Portal early. DoD is left for the judge to win. This plan needs both to be playable.

**To run it without the internet,** do this once on the laptop while you're online:

```bash
git switch main
git pull
npm install
npm run build
```

Then, at the venue, run `npm run preview` and open the link it prints with `?demo` at the end, such as `http://localhost:4173/?demo`.

1. **Hub:** walk around and show the nine Portals.
2. **APJ:** start running. Potato Mode hits, and we carry on as a potato.
3. **Lose on purpose:** show the funny Title and the Aura loss.
4. **DoD:** hand the device to a judge and let them draw.
5. **They win:** attendance reaches 75%, the Final Portal opens, and we graduate.

If the judge loses in DoD, let them retry. Losing is part of the joke.

**Before 9 January:**

- [ ] Someone outside the team has played every Mission without help
- [ ] The game works on a laptop and at least two different phones
- [ ] The whole demo runs with the internet switched off, from a laptop copy
- [ ] The live link and its QR code work on someone else's device
- [ ] We have a screen recording as backup
- [ ] We have practised the demo five times

---

## 7. Notes for the core lead

**Build order.** Steps 1 to 7 are done. Only the leaderboard is left.

1. Project setup, automatic tests, GitHub Pages and `main` protection
2. `MissionScene`, `finish()`, result screen and one tiny sample Mission. **This unblocks everyone else.**
3. Hub with nine Portals, and the "Under Construction" screen
4. Nickname, Avatar, Aura, Cards, Titles, and saving on the device
5. Final Portal and graduation scene
6. Random Events
7. Demo Mode
8. Online leaderboard

**On the night of 4 January**

1. Merge the last Missions that can be played from start to finish.
2. For a merged Mission that isn't good enough, change `status` to `'teaser'` in its `index.ts`. Its Portal then shows "Under Construction". A Mission that never merged does this by itself.
3. Rehearse the demo with the real Missions. The Final Portal counts only playable Dimensions, so the number of wins needed changes by itself.

**Details to get right**

- **Wins needed for the Final Portal:** 75% of playable Dimensions, rounded up (9 → 7, 7 → 6, 5 → 4).
- **Leaderboard:** Supabase's free plan, storing only nickname, optional branch and Aura. Only the publishable key goes in the game, with row-level security switched on. Free projects pause after a week of inactivity, so open it before judging. Scores can be faked, which is fine for a hackathon.
- **Nicknames are public:** limit the length and filter offensive words.
- **You're the only reviewer.** Pick one backup person who can approve pull requests if you're unavailable.
