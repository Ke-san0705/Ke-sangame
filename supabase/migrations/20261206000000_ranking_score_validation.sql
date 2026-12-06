begin;

-- Match src/lib/score.ts. Use bigint for intermediate products and round the
-- nonnegative correct-answer subtotal before subtracting the miss penalty.
create function public.calculate_ranking_score(
  p_level integer, p_correct_count integer, p_miss_count integer, p_max_combo integer
)
returns bigint
language sql
immutable
strict
set search_path = ''
as $$
  select (
    p_correct_count::bigint * (array[100, 130, 170, 220, 280])[p_level]
    * case
        when p_correct_count = 0 and p_miss_count = 0 then 10
        when p_miss_count = 0 then 12
        when p_correct_count::bigint * 10 >= (p_correct_count::bigint + p_miss_count) * 9 then 11
        else 10
      end
    * (10 + least(5, p_max_combo / 5)) + 50
  ) / 100 - p_miss_count::bigint * 20;
$$;

revoke all on function public.calculate_ranking_score(integer, integer, integer, integer)
  from public, anon, authenticated;

-- Four correct answers per second allows 250 ms per question, including
-- reading and answering. At Lv.5 the 60-second ceiling is 120,960 points.
create or replace function public.submit_score_attack_score(
  p_day date,
  p_domain text,
  p_level integer,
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
  calculated_score bigint;
  accepted_at timestamptz := statement_timestamp();
begin
  if p_day is distinct from (accepted_at at time zone 'Asia/Tokyo')::date
     or p_domain is null or p_domain not in ('arithmetic', 'geometry', 'algebra', 'calculus')
     or p_level is null or p_level not between 1 and 5
     or p_device_id is null then
    raise exception using errcode = '22023', message = 'Invalid score attack category or device ID';
  end if;

  -- Apply the same pace limits as the standard 60-second dojo category.
  if p_correct_count is null or p_correct_count not between 0 and 60 * 4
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

  calculated_score := public.calculate_ranking_score(p_level, p_correct_count, p_miss_count, p_max_combo);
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
      nickname, challenge_day, domain, level, score, correct_count, miss_count, max_combo, device_id, submitted_at
    )
    values (
      clean_nickname, p_day, p_domain, p_level, calculated_score::integer, p_correct_count, p_miss_count, p_max_combo, p_device_id, accepted_at
    )
    returning entry.id, entry.nickname, entry.score;
end;
$$;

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

-- Keep the leaderboard's existing units. Smash uses the spawn/charge rules
-- from monsterHunt.ts and charge.ts. Setsuna counts regular wins only.
create function public.calculate_smash_ranking_score(p_stats jsonb)
returns integer
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  stats record;
  step record;
  step_count integer := 0;
  prefix_critical integer := 0;
  prefix_combo integer := 0;
  last_combo integer := 0;
  combo_breaks integer := 0;
  power bigint := 0;
  pace_ms double precision;
  seconds double precision;
  rate double precision;
  cap integer;
  enemies integer := 3;
  step_seconds double precision;
  step_elapsed_ms double precision;
  previous_elapsed_ms double precision := 0;
  previous_seconds double precision := 0;
  progress double precision := 0;
  multiplier double precision := 1;
begin
  select * into stats from jsonb_to_record(p_stats) as result(
    "elapsedMs" double precision, "durationSeconds" integer, level integer,
    "correctCount" integer, "missCount" integer, "maxCombo" integer,
    "criticalCount" integer, "calculationScore" bigint, "lowPower" boolean, "chargeSteps" jsonb
  );

  if (stats."elapsedMs" >= 0 and stats."elapsedMs" < 'Infinity'::double precision
      and stats."durationSeconds" in (0, 30, 60, 120)
      and stats.level between 1 and 5
      and stats."correctCount" >= 0 and stats."missCount" >= 0
      and stats."maxCombo" between 0 and stats."correctCount"
      and stats."criticalCount" between 0 and stats."correctCount"
      and stats."lowPower" is not null
      and jsonb_typeof(stats."chargeSteps") = 'array') is not true then
    raise exception using errcode = '22023', message = 'Invalid Smash result';
  end if;

  if stats."durationSeconds" = 0 then
    if stats."missCount" <> 1 or stats."maxCombo" <> stats."correctCount" then
      raise exception using errcode = '22023', message = 'Invalid untimed Smash result';
    end if;
  elsif abs(stats."elapsedMs" - stats."durationSeconds" * 1000) > 0.001 then
    raise exception using errcode = '22023', message = 'Invalid Smash duration';
  end if;

  -- Use the configured timer for timed runs and allow a partial interval
  -- plus the final failed attempt in untimed runs.
  pace_ms := case when stats."durationSeconds" = 0 then stats."elapsedMs" else stats."durationSeconds" * 1000 end;
  if stats."correctCount" > ceil(pace_ms / 250)
     or stats."correctCount"::bigint + stats."missCount" > ceil(pace_ms / 100) + (stats."durationSeconds" = 0)::integer
     or stats."maxCombo"::bigint * (stats."missCount"::bigint + 1) < stats."correctCount" then
    raise exception using errcode = '22023', message = 'Invalid Smash answer counts or pace';
  end if;

  if stats."calculationScore" is distinct from public.calculate_ranking_score(
    stats.level, stats."correctCount", stats."missCount", stats."maxCombo"
  ) then
    raise exception using errcode = '22023', message = 'Smash calculation score does not match result';
  end if;

  if jsonb_array_length(stats."chargeSteps") > least(stats."correctCount", 30) then
    raise exception using errcode = '22023', message = 'Invalid Smash charge history';
  end if;

  -- By 300 seconds every field is full even without charge at Lv.1.
  seconds := least(300, stats."elapsedMs" / 1000);
  rate := 0.72::double precision + 0.10::double precision * (stats.level - 1);
  cap := case when stats."lowPower" then 200 else 224 end;

  -- The client stops tracking individual charge changes at power 300.
  -- Replay that bounded prefix and integrate the same spawn progress.
  for step in
    select entry.*
    from jsonb_array_elements(stats."chargeSteps") with ordinality as history(value, position)
    cross join lateral jsonb_to_record(history.value) as entry(
      "elapsedMs" double precision, combo integer, critical boolean
    )
    order by history.position
  loop
    step_elapsed_ms := step."elapsedMs";
    if power >= 300 or (step_elapsed_ms between previous_elapsed_ms and stats."elapsedMs"
        and step_count <= ceil(step_elapsed_ms / 100)
        and step.combo in (1, last_combo + 1) and step.critical is not null) is not true then
      raise exception using errcode = '22023', message = 'Invalid Smash charge history';
    end if;

    step_seconds := least(seconds, step_elapsed_ms / 1000);
    progress := progress + multiplier * (
      (rate * step_seconds + 0.010::double precision * (step_seconds ^ 2) / 2)
      - (rate * previous_seconds + 0.010::double precision * (previous_seconds ^ 2) / 2)
    );
    previous_elapsed_ms := step_elapsed_ms;
    previous_seconds := step_seconds;
    step_count := step_count + 1;
    prefix_critical := prefix_critical + step.critical::integer;
    prefix_combo := greatest(prefix_combo, step.combo);
    combo_breaks := combo_breaks + (last_combo > 0 and step.combo = 1)::integer;
    last_combo := step.combo;
    power := 10 * step_count + 5 * prefix_combo + 8 * prefix_critical;
    multiplier := 1 + 0.5 * least(1, power::double precision / 300);
  end loop;

  if (power < 300 and step_count <> stats."correctCount")
     or combo_breaks > stats."missCount"
     or stats."maxCombo" not between prefix_combo and greatest(prefix_combo, last_combo + (stats."correctCount" - step_count))
     or stats."criticalCount" not between prefix_critical and prefix_critical + (stats."correctCount" - step_count)
     or (combo_breaks = stats."missCount" and stats."maxCombo" <> greatest(prefix_combo, last_combo + (stats."correctCount" - step_count))) then
    raise exception using errcode = '22023', message = 'Smash charge history does not match result';
  end if;

  progress := progress + multiplier * (
    (rate * seconds + 0.010::double precision * (seconds ^ 2) / 2)
    - (rate * previous_seconds + 0.010::double precision * (previous_seconds ^ 2) / 2)
  );
  enemies := least(cap::double precision, enemies + floor(progress))::integer;
  if stats."durationSeconds" = 0 then
    power := 10 * stats."correctCount"::bigint + 5 * stats."maxCombo"::bigint + 8 * stats."criticalCount"::bigint;
    return least(enemies, power / 15)::integer;
  end if;
  return enemies;
end;
$$;

create function public.calculate_setsuna_ranking_score(p_stats jsonb)
returns integer
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  elapsed_ms double precision := (p_stats->>'elapsedMs')::double precision;
  reactions jsonb := p_stats->'winReactionMs';
  reaction jsonb;
  reaction_ms double precision;
  wins integer := 0;
  minimum_ms double precision := 0;
begin
  if (elapsed_ms >= 0 and elapsed_ms < 'Infinity'::double precision
      and jsonb_typeof(reactions) = 'array') is not true then
    raise exception using errcode = '22023', message = 'Invalid Setsuna result';
  end if;

  -- Every regular win has a signal delay and an inter-round delay before
  -- the final loss. Allow one millisecond per win for clock precision.
  if jsonb_array_length(reactions)::bigint * 2749 > elapsed_ms then
    raise exception using errcode = '22023', message = 'Invalid Setsuna pace';
  end if;
  for reaction in
    select value from jsonb_array_elements(reactions) with ordinality order by ordinality
  loop
    if jsonb_typeof(reaction) <> 'number' then
      raise exception using errcode = '22023', message = 'Invalid Setsuna win';
    end if;
    reaction_ms := reaction::double precision;
    -- Match reactionLimit() and judgeDuel() for the number of prior regular wins.
    if reaction_ms < 0 or reaction_ms >= greatest(650, 1500 - wins::bigint * 75) then
      raise exception using errcode = '22023', message = 'Invalid Setsuna reaction time';
    end if;
    minimum_ms := minimum_ms + 2749 + reaction_ms;
    wins := wins + 1;
  end loop;
  if minimum_ms > elapsed_ms then
    raise exception using errcode = '22023', message = 'Invalid Setsuna pace';
  end if;
  return wins;
end;
$$;

revoke all on function public.calculate_smash_ranking_score(jsonb), public.calculate_setsuna_ranking_score(jsonb)
  from public, anon, authenticated;

-- Retire the old signature so a client cannot bypass the result checks.
drop function public.submit_play_ranking(text, text, integer, uuid);

create function public.submit_play_ranking(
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

revoke all on function public.submit_play_ranking(text, text, integer, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_play_ranking(text, text, integer, uuid, jsonb)
  to anon, authenticated;

commit;

-- Optional cleanup. Review and run separately in SQL Editor if desired.
-- The dojo table lacks max_combo, so use the largest possible combo as its
-- upper bound. Historical Smash rows only have a KO count, so use the
-- global field cap. Historical Setsuna rows lack the timings needed for cleanup.
/*
delete from public.score_attack_ranking_entries as entry
where entry.correct_count > 60 * 4
   or entry.score > public.calculate_ranking_score(
        entry.level, entry.correct_count, entry.miss_count, entry.max_combo
      );

delete from public.ranking_entries as entry
where (entry.duration_seconds > 0 and entry.correct_count::bigint > entry.duration_seconds * 4)
   or entry.score > public.calculate_ranking_score(
        entry.level, entry.correct_count, entry.miss_count, entry.correct_count
      );

delete from public.play_ranking_entries
where mode = 'smash' and score > 224;
*/
