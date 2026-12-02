begin;

create table public.score_attack_ranking_entries (
  id bigint generated always as identity primary key,
  nickname text not null check (char_length(nickname) between 1 and 10),
  challenge_day date not null,
  domain text not null check (domain in ('arithmetic', 'geometry', 'algebra', 'calculus')),
  score integer not null,
  correct_count integer not null check (correct_count between 0 and 300),
  miss_count integer not null check (miss_count between 0 and 600 - correct_count),
  max_combo integer not null check (max_combo between 0 and correct_count),
  device_id uuid not null,
  submitted_at timestamptz not null
);

create index score_attack_ranking_order_idx on public.score_attack_ranking_entries
  (challenge_day, domain, score desc, submitted_at, id);

create table public.score_attack_ranking_cooldowns (
  device_id uuid primary key,
  submitted_at timestamptz not null
);

alter table public.score_attack_ranking_entries enable row level security;
alter table public.score_attack_ranking_cooldowns enable row level security;
revoke all on public.score_attack_ranking_entries, public.score_attack_ranking_cooldowns
  from public, anon, authenticated;

create function public.submit_score_attack_score(
  p_day date,
  p_domain text,
  p_score integer,
  p_nickname text,
  p_correct_count integer,
  p_miss_count integer,
  p_max_combo integer,
  p_device_id uuid
)
returns table (id bigint, nickname text, score integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_nickname text := regexp_replace(p_nickname, '^[[:space:]　]+|[[:space:]　]+$', '', 'g');
  attempts bigint := p_correct_count::bigint + p_miss_count;
  accuracy_tenths integer;
  combo_tenths integer;
  calculated_score integer;
  accepted_at timestamptz := statement_timestamp();
begin
  if p_day is distinct from (accepted_at at time zone 'Asia/Tokyo')::date
     or p_domain is null or p_domain not in ('arithmetic', 'geometry', 'algebra', 'calculus')
     or p_device_id is null then
    raise exception using errcode = '22023', message = 'Invalid score attack category or device ID';
  end if;

  -- Apply the same pace limits as the standard 60-second rankings.
  if p_correct_count is null or p_correct_count not between 0 and 300
     or p_miss_count is null or p_miss_count < 0 or attempts > 600 then
    raise exception using errcode = '22023', message = 'Invalid answer counts or pace';
  end if;
  if p_max_combo is null or p_max_combo not between 0 and p_correct_count
     or p_max_combo * (p_miss_count + 1) < p_correct_count then
    raise exception using errcode = '22023', message = 'Invalid maximum combo';
  end if;

  if clean_nickname is null or char_length(clean_nickname) not between 1 and 10
     or clean_nickname ~ '[[:cntrl:]]' or exists (
       select 1 from public.ranking_blocked_words as blocked
       where strpos(lower(normalize(clean_nickname, NFKC)), lower(normalize(blocked.word, NFKC))) > 0
     ) then
    raise exception using errcode = '22023', message = 'Invalid nickname';
  end if;

  -- Match src/lib/score.ts with the fixed Lv.3 base of 170 points.
  accuracy_tenths := case
    when attempts = 0 then 10
    when p_miss_count = 0 then 12
    when p_correct_count * 10 >= attempts * 9 then 11
    else 10
  end;
  combo_tenths := 10 + least(5, p_max_combo / 5);
  calculated_score := (p_correct_count * 170 * accuracy_tenths * combo_tenths + 50) / 100
    - p_miss_count * 20;
  if p_score is distinct from calculated_score then
    raise exception using errcode = '22023', message = 'Score does not match result';
  end if;

  insert into public.score_attack_ranking_cooldowns as cooldown (device_id, submitted_at)
  values (p_device_id, accepted_at)
  on conflict (device_id) do update
    set submitted_at = excluded.submitted_at
    where cooldown.submitted_at <= excluded.submitted_at - interval '30 seconds';

  if not found then
    raise exception using errcode = 'PT429', message = 'Wait 30 seconds between submissions';
  end if;

  return query
    insert into public.score_attack_ranking_entries as entry (
      nickname, challenge_day, domain, score, correct_count, miss_count, max_combo, device_id, submitted_at
    )
    values (
      clean_nickname, p_day, p_domain, calculated_score, p_correct_count, p_miss_count, p_max_combo, p_device_id, accepted_at
    )
    returning entry.id, entry.nickname, entry.score;
end;
$$;

create function public.get_score_attack_rankings(p_day date, p_domain text)
returns table (id bigint, nickname text, score integer)
language sql
stable
security definer
set search_path = ''
as $$
  select entry.id, entry.nickname, entry.score
  from public.score_attack_ranking_entries as entry
  where entry.challenge_day = p_day
    and entry.challenge_day = (statement_timestamp() at time zone 'Asia/Tokyo')::date
    and entry.domain = p_domain
  order by entry.score desc, entry.submitted_at, entry.id
  limit 50;
$$;

revoke all on function public.submit_score_attack_score(date, text, integer, text, integer, integer, integer, uuid)
  from public, anon, authenticated;
revoke all on function public.get_score_attack_rankings(date, text) from public, anon, authenticated;
grant execute on function public.submit_score_attack_score(date, text, integer, text, integer, integer, integer, uuid)
  to anon, authenticated;
grant execute on function public.get_score_attack_rankings(date, text) to anon, authenticated;

commit;
