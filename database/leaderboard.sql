-- The online leaderboard. Paste all of this into Supabase's SQL Editor and choose Run.
-- Running it again is safe and keeps the scores.
-- The limits here match src/core/player.ts and scores.ts. A test checks that everything the game allows fits.

create table if not exists public.scores (
  nickname text not null
    check (char_length(nickname) between 2 and 14)
    check (nickname ~ '^[A-Za-z0-9._-]+( [A-Za-z0-9._-]+)*$')
    check (nickname ~ '[A-Za-z0-9]'),
  -- Empty if the player didn't say.
  branch text not null
    check (branch in (
      '', 'CSE', 'CSAI', 'CSDS', 'CSDA', 'CIOT', 'IT', 'ITNS', 'MAC', 'ECE', 'ECAM',
      'EVDT', 'EE', 'ICE', 'ME', 'MEEV', 'CE', 'GI', 'BT', 'Other'
    )),
  aura integer not null check (aura between -100000 and 100000),
  primary key (nickname, branch)
);

create index if not exists scores_best_first on public.scores (aura desc);

-- Anyone may read the scores. Nobody may change them directly, only through submit_score below.
alter table public.scores enable row level security;
drop policy if exists "Anyone can read the scores" on public.scores;
create policy "Anyone can read the scores" on public.scores for select to anon using (true);
revoke all on public.scores from anon, authenticated;
grant select on public.scores to anon;

-- Adds a score, or raises an existing one. It never lowers one.
create or replace function public.submit_score(new_nickname text, new_branch text, new_aura integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.scores as old (nickname, branch, aura)
  values (new_nickname, new_branch, new_aura)
  on conflict (nickname, branch) do update set aura = excluded.aura where excluded.aura > old.aura;
$$;

revoke all on function public.submit_score from public, anon, authenticated;
grant execute on function public.submit_score to anon;
