-- 計算無双 訪問カウント（アクセス解析）
-- 記録するのは日付（JST）と端末識別子（ランキングで使用中のdevice_id）のみ。
-- IPアドレス・User-Agent・リファラ等は保存しない。
-- 1端末1日1カウント。書き込み・読み取りはRPC経由のみ（テーブル直接アクセスはanon不可）。
-- 再実行しても壊れないよう if not exists / create or replace で書いてある。

begin;

create table if not exists public.visit_days (
  visit_day date not null,
  device_id uuid not null,
  primary key (visit_day, device_id)
);

alter table public.visit_days enable row level security;
revoke all on public.visit_days from public, anon, authenticated;

-- 訪問を記録する。日付はサーバー側でJSTの今日に決定する（クライアント申告は受けない）。
-- 同日・同端末の再送は主キー競合で無視される（冪等）。
create or replace function public.record_visit(p_device_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_device_id is null then
    raise exception using errcode = '22023', message = 'Invalid device ID';
  end if;

  insert into public.visit_days (visit_day, device_id)
  values ((now() at time zone 'Asia/Tokyo')::date, p_device_id)
  on conflict (visit_day, device_id) do nothing;
end;
$$;

-- 集計を返す: 今日の訪問端末数、累計の訪問端末数（全期間のユニーク端末）、
-- 直近14日の日別訪問端末数（訪問ゼロの日も0で含める）。
create or replace function public.get_visit_stats()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Asia/Tokyo')::date as day
  ),
  days as (
    select (today.day - offset_days)::date as day
    from today, generate_series(13, 0, -1) as offset_days
  )
  select jsonb_build_object(
    'today', (
      select count(*) from public.visit_days, today
      where visit_days.visit_day = today.day
    ),
    'total', (
      select count(distinct device_id) from public.visit_days
    ),
    'daily', (
      select coalesce(jsonb_agg(
        jsonb_build_object('day', days.day, 'visitors', coalesce(counts.visitors, 0))
        order by days.day
      ), '[]'::jsonb)
      from days
      left join (
        select visit_day, count(*) as visitors
        from public.visit_days
        group by visit_day
      ) as counts on counts.visit_day = days.day
    )
  );
$$;

revoke all on function public.record_visit(uuid) from public, anon, authenticated;
revoke all on function public.get_visit_stats() from public, anon, authenticated;
grant execute on function public.record_visit(uuid) to anon, authenticated;
grant execute on function public.get_visit_stats() to anon, authenticated;

commit;
