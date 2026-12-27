# The leaderboard

For the core lead. Mission owners don't need this.

The leaderboard shows each player's best Aura. Until you do the setup below, or whenever the database can't be reached, it shows the scores saved on the device.

## Set it up once

1. Sign up at [supabase.com](https://supabase.com) and create a project on the free plan. Choose Mumbai as the region. Supabase also asks for a database password. Let it generate one and keep it to yourself, because the game doesn't need it.
2. Open **SQL Editor**, paste in all of [leaderboard.sql](../database/leaderboard.sql) and choose **Run**. If it warns about a destructive operation, that is expected on an empty project.
3. Choose **Connect** at the top. Copy the **project URL** and the **publishable key**, which starts with `sb_publishable_`.
4. Put both in `PROJECT` in [online-scores.ts](../src/core/online-scores.ts), run `npm run check` and open a pull request.

The publishable key is safe to share, because the database lets it only read scores and send new ones. **Never put the secret key (`sb_secret_...`) or the database password in this repo.** Anyone could then delete everything.

## What it stores

One row for each nickname and branch, with the best Aura. Nothing else.

- Only the live site sends scores. Demo Mode and copies on a laptop don't.
- The database refuses nicknames that are too long, unknown branches and impossible Aura.
- Two people with the same nickname and branch share a row.
- Aura belongs to the device. After someone changes their nickname, their next Mission adds a row under the new one, and the old row stays.
- A determined person can send a fake score. That is fine for a hackathon.

## Look after it

| To do this | Do this in Supabase |
|---|---|
| Remove a rude or fake score | **Table Editor** → `scores` → delete the row |
| Start again from nothing | In **SQL Editor**, run `truncate scores;` |
| Wake it up | Free projects can pause after about a week without use. Open the project and restore it |

A deleted score can come back, because a player's device sends their best again when they next play or open the leaderboard. Rude nicknames are also hidden by the game itself.

**The day before judging,** finish a Mission on the live site and open the leaderboard. It should say "Everyone's best Aura." and include you.

If you add a branch or change the nickname length in `src/core/player.ts`, the database needs the same change. `npm test` fails if the database would refuse something the game allows. The SQL file only creates the table if it's missing, so on the live database you must also drop the `scores` table before running it again. That deletes the scores.
