begin;

create table if not exists public.education_days (
  device_id uuid not null,
  study_day date not null,
  lessons integer not null default 0 check (lessons >= 0),
  streak integer not null default 0 check (streak >= 0),
  diagnosis_starts integer not null default 0,
  primary key (device_id, study_day)
);

alter table public.education_days enable row level security;
revoke all on public.education_days from public, anon, authenticated;

-- 累計完了数。同日の再送や古いリクエストの遅着で進捗を戻さない。
create or replace function public.record_education_day(p_device_id uuid, p_lessons integer, p_streak integer)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.education_days as d (device_id, study_day, lessons, streak)
  values (p_device_id, (now() at time zone 'Asia/Tokyo')::date, p_lessons, p_streak)
  on conflict (device_id, study_day) do update
    set lessons = excluded.lessons, streak = excluded.streak
    where excluded.lessons >= d.lessons
      and (excluded.lessons, excluded.streak) <> (d.lessons, d.streak);
$$;

-- 診断開始回数はサーバーで加算。日次記録との到着順に依存しない。
create or replace function public.record_diagnosis_start(p_device_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.education_days as d (device_id, study_day, diagnosis_starts)
  values (p_device_id, (now() at time zone 'Asia/Tokyo')::date, 1)
  on conflict (device_id, study_day) do update
    set diagnosis_starts = d.diagnosis_starts + 1;
$$;

revoke all on function public.record_education_day(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.record_diagnosis_start(uuid) from public, anon, authenticated;
grant execute on function public.record_education_day(uuid, integer, integer) to anon, authenticated;
grant execute on function public.record_diagnosis_start(uuid) to anon, authenticated;

commit;
