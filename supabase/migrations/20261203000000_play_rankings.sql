begin;

create table public.play_ranking_entries (
  id bigint generated always as identity primary key,
  mode text not null check (mode in ('smash', 'setsuna')),
  nickname text not null check (char_length(nickname) between 1 and 10),
  score integer not null check (score >= 0),
  submitted_at timestamptz not null
);

create index play_ranking_order_idx on public.play_ranking_entries
  (mode, score desc, submitted_at, id);

create table public.play_ranking_cooldowns (
  device_id uuid primary key,
  submitted_at timestamptz not null
);

alter table public.play_ranking_entries enable row level security;
alter table public.play_ranking_cooldowns enable row level security;
revoke all on public.play_ranking_entries, public.play_ranking_cooldowns
  from public, anon, authenticated;

create function public.submit_play_ranking(p_mode text, p_nickname text, p_score integer, p_device_id uuid)
returns table (id bigint, nickname text, score integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_nickname text := regexp_replace(p_nickname, '^[[:space:]　]+|[[:space:]　]+$', '', 'g');
  accepted_at timestamptz := statement_timestamp();
begin
  if p_mode is null or p_mode not in ('smash', 'setsuna')
     or p_score is null or p_score < 0 or p_device_id is null then
    raise exception using errcode = '22023', message = 'Invalid mode, score or device ID';
  end if;

  if clean_nickname is null or char_length(clean_nickname) not between 1 and 10
     or clean_nickname ~ '[[:cntrl:]]' or exists (
       select 1 from public.ranking_blocked_words as blocked
       where strpos(lower(normalize(clean_nickname, NFKC)), lower(normalize(blocked.word, NFKC))) > 0
     ) then
    raise exception using errcode = '22023', message = 'Invalid nickname';
  end if;

  insert into public.play_ranking_cooldowns as cooldown (device_id, submitted_at)
  values (p_device_id, accepted_at)
  on conflict (device_id) do update
    set submitted_at = excluded.submitted_at
    where cooldown.submitted_at <= excluded.submitted_at - interval '30 seconds';

  if not found then
    raise exception using errcode = 'PT429', message = 'Wait 30 seconds between submissions';
  end if;

  return query
    insert into public.play_ranking_entries as entry (mode, nickname, score, submitted_at)
    values (p_mode, clean_nickname, p_score, accepted_at)
    returning entry.id, entry.nickname, entry.score;
end;
$$;

create function public.get_play_rankings(p_mode text)
returns table (id bigint, nickname text, score integer)
language sql
stable
security definer
set search_path = ''
as $$
  select entry.id, entry.nickname, entry.score
  from public.play_ranking_entries as entry
  where entry.mode = p_mode
  order by entry.score desc, entry.submitted_at, entry.id
  limit 50;
$$;

revoke all on function public.submit_play_ranking(text, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.get_play_rankings(text) from public, anon, authenticated;
grant execute on function public.submit_play_ranking(text, text, integer, uuid) to anon, authenticated;
grant execute on function public.get_play_rankings(text) to anon, authenticated;

commit;
