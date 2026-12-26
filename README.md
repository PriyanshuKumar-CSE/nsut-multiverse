# NSUT: The Multiverse

A funny 2D browser game about NSUT life: one campus, nine absurd Dimensions.

**Play:** https://priyanshukumar-cse.github.io/nsut-multiverse/

**Building a Mission?** Read the [team plan](docs/TEAM_PLAN.md) first, then your own brief in section 5. When you're ready to code, follow [Making a Mission](docs/MAKING_A_MISSION.md).

## Start

You need:

- [Git](https://git-scm.com)
- [Node.js](https://nodejs.org) 22.12 or newer
- Google Chrome, for the browser tests
- to be added to this repo by the core lead, so you can push your branch

**On Windows, run every command in Git Bash**, which is installed with Git.

```bash
git clone https://github.com/PriyanshuKumar-CSE/nsut-multiverse.git
cd nsut-multiverse
npm install
npm run dev
```

Open the link it prints. To play on your phone, connect to the same Wi-Fi and open the "Network" link.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the game and reloads when you save |
| `npm test` | Tests the game rules (`logic.test.ts` files) |
| `npm run check` | Runs everything GitHub checks. Use it before opening a pull request |

## Send your work

These examples use the Canteen Mission. Swap in your own folder name.

**1. Make a branch before you start:**

```bash
git switch main
git pull
git switch -c mission/canteen
```

**2. Build your Mission, then check it:**

```bash
npm run check
```

**3. Save and upload it:**

```bash
git add src/missions/canteen public/assets/missions/canteen
git commit -m "Canteen: add stage 1"
git push -u origin mission/canteen
```

If you don't have an assets folder yet, leave out `public/assets/missions/canteen`.

**4. Open a pull request.** Do this on GitHub. It can merge once the check passes and the core lead approves. Merging to `main` updates the live game.

Nobody pushes straight to `main`, and passwords or secret keys never go in this repo because it is public.
