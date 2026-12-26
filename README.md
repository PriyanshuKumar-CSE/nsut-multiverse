# NSUT: The Multiverse

A funny 2D browser game about NSUT life: one campus, nine absurd Dimensions.

**Play:** https://priyanshukumar-cse.github.io/nsut-multiverse/

**Building a Mission?** Read the [team plan](docs/TEAM_PLAN.md) first, then your own brief in section 5.

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer, and Google Chrome for the browser tests.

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

```bash
git switch main && git pull
git switch -c mission/canteen       # use your own folder name
# ...build and test...
npm run check
git add src/missions/canteen
git add public/assets/missions/canteen   # only if you added art or sound
git commit -m "Canteen: add stage 1"
git push -u origin mission/canteen
```

Then open a pull request on GitHub. It can merge once the check passes and the core lead approves. Merging to `main` updates the live game.

Nobody pushes straight to `main`, and passwords or secret keys never go in this repo because it is public.
