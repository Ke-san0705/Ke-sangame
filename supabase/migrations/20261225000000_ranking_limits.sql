begin;

create or replace function public.submit_ranking_score(p_nickname text,
  p_operation text,
  p_level integer,
  p_duration_seconds integer,
  p_correct_count integer,
  p_miss_count integer,
  p_max_combo integer,
  p_device_id uuid
)
returns table (id bigint, nickname text, score integer, submitted_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_nickname text := regexp_replace(p_nickname, '^[[:space:]　]+|[[:space:]　]+$', '', 'g');
  attempts bigint := p_correct_count::bigint + p_miss_count;
  calculated_score bigint;
  accepted_at timestamptz;
begin
  if p_operation is null or p_operation not in ('add', 'subtract', 'multiply', 'divide', 'mix')
     or p_level is null or p_level not between 1 and 5
     or p_duration_seconds is null or p_duration_seconds not in (0, 30, 60, 120)
     or p_device_id is null then
    raise exception using errcode = '22023', message = 'Invalid ranking category or device ID';
  end if;

  if p_correct_count is null or p_correct_count < 0 or p_miss_count is null or p_miss_count < 0 then
    raise exception using errcode = '22023', message = 'Invalid answer counts';
  end if;

  if p_duration_seconds = 0 then
    -- No timer is submitted for accuracy. Allow one hour at four answers/sec.
    if p_correct_count > 14400 then
      raise exception using errcode = '22023', message = 'Accuracy count exceeds ranking limit';
    end if;
    if p_miss_count <> 1 or p_max_combo is distinct from p_correct_count then
      raise exception using errcode = '22023', message = 'Accuracy mode requires an unbroken streak and one final miss';
    end if;
  else
    -- Timed categories cap correct answers at four per second and total inputs at ten per second.
    if p_correct_count > p_duration_seconds * 4 or attempts > p_duration_seconds * 10 then
      raise exception using errcode = '22023', message = 'Invalid answer counts or pace';
    end if;

    if p_max_combo is null or p_max_combo not between 0 and p_correct_count
       or p_max_combo::bigint * (p_miss_count + 1) < p_correct_count then
      raise exception using errcode = '22023', message = 'Invalid maximum combo';
    end if;
  end if;

  if clean_nickname is null or char_length(clean_nickname) not between 1 and 10
     or clean_nickname ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'Invalid nickname';
  end if;

  if exists (
    select 1 from public.ranking_blocked_words as blocked
    where strpos(lower(normalize(clean_nickname, NFKC)), lower(normalize(blocked.word, NFKC))) > 0
  ) then
    raise exception using errcode = '22023', message = 'Nickname contains a blocked word';
  end if;

  calculated_score := public.calculate_ranking_score(p_level, p_correct_count, p_miss_count, p_max_combo);

  if calculated_score > 2147483647 then
    raise exception using errcode = '22023', message = 'Score exceeds the ranking storage range';
  end if;

  -- The unique device row serializes submissions, including across categories.
  insert into public.ranking_cooldowns as cooldown (device_id, submitted_at)
  values (p_device_id, clock_timestamp())
  on conflict (device_id) do update
    set submitted_at = clock_timestamp()
    where cooldown.submitted_at <= clock_timestamp() - interval '30 seconds'
  returning cooldown.submitted_at into accepted_at;

  if not found then
    raise exception using errcode = 'PT429', message = 'Wait 30 seconds between submissions';
  end if;

  return query
    insert into public.ranking_entries as entry (
      nickname, operation, level, duration_seconds, correct_count, miss_count, score, submitted_at
    )
    values (
      clean_nickname, p_operation, p_level, p_duration_seconds,
      p_correct_count, p_miss_count, calculated_score::integer, accepted_at
    )
    returning entry.id, entry.nickname, entry.score, entry.submitted_at;
end;
$$;

create or replace function public.submit_play_ranking(
  p_mode text, p_nickname text, p_score integer, p_device_id uuid, p_stats jsonb
)
returns table (id bigint, nickname text, score integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_nickname text := regexp_replace(p_nickname, '^[[:space:]　]+|[[:space:]　]+$', '', 'g');
  accepted_at timestamptz := statement_timestamp();
  calculated_score integer;
begin
  if p_mode is null or p_mode not in ('smash', 'setsuna')
     or p_score is null or p_score < 0 or p_device_id is null
     or jsonb_typeof(p_stats) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Invalid mode, score or device ID';
  end if;

  -- Limit untimed submissions to one hour before replaying any history.
  -- Existing calculators still check timed duration, pace and exact scores.
  if jsonb_typeof(p_stats->'elapsedMs') is distinct from 'number'
     or (p_stats->>'elapsedMs')::numeric not between 0 and 3600000 then
    raise exception using errcode = '22023', message = 'Invalid ranking duration';
  end if;

  if p_mode = 'smash' then
    if p_score > (case when (p_stats->>'lowPower')::boolean then 200 else 224 end)
       or (p_stats->>'correctCount')::numeric > 14400 then
      raise exception using errcode = '22023', message = 'Smash result exceeds ranking limit';
    end if;
  end if;

  if clean_nickname is null or char_length(clean_nickname) not between 1 and 10
     or clean_nickname ~ '[[:cntrl:]]' or exists (
       select 1 from public.ranking_blocked_words as blocked
       where strpos(lower(normalize(clean_nickname, NFKC)), lower(normalize(blocked.word, NFKC))) > 0
     ) then
    raise exception using errcode = '22023', message = 'Invalid nickname';
  end if;

  calculated_score := case p_mode
    when 'smash' then public.calculate_smash_ranking_score(p_stats)
    when 'setsuna' then public.calculate_setsuna_ranking_score(p_stats)
  end;
  if p_score is distinct from calculated_score then
    raise exception using errcode = '22023', message = 'Score does not match result';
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
    values (p_mode, clean_nickname, calculated_score, accepted_at)
    returning entry.id, entry.nickname, entry.score;
end;
$$;

commit;
