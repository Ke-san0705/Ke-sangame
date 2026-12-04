begin;

set local role anon;

do $$
declare
  today date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
  device constant uuid := '17700000-0000-4000-8000-000000000001';
  other_device constant uuid := '17700000-0000-4000-8000-000000000002';
  third_device constant uuid := '17700000-0000-4000-8000-000000000003';
  stored record;
begin
  begin
    perform public.submit_score_attack_score(today, 'geometry', 3, 1832, '計算好き', 9, 1, 5, device);
    raise exception 'Submitted a score that differs from the shared formula';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.submit_score_attack_score(today - 1, 'geometry', 3, 0, '計算好き', 0, 0, 0, device);
    raise exception 'Submitted a score for a previous day';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.submit_score_attack_score(today, 'geometry', 3, 1663, '計算好き', 9, 1, 4, device);
    raise exception 'Submitted an impossible combo';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.submit_score_attack_score(today, 'geometry', 6, 0, '計算好き', 0, 0, 0, device);
    raise exception 'Submitted a score for an invalid level';
  exception when invalid_parameter_value then null;
  end;

  -- 90% accuracy and 5 combo: round(9 * 170 * 1.1 * 1.1) - 20.
  select * into strict stored from public.submit_score_attack_score(today, 'geometry', 3, 1831, ' 計算好き ', 9, 1, 5, device);
  if stored.nickname <> '計算好き' or stored.score <> 1831 then
    raise exception 'Unexpected ranking entry';
  end if;

  begin
    perform public.submit_score_attack_score(today, 'algebra', 5, 0, '計算好き', 0, 0, 0, device);
    raise exception 'Bypassed the score attack cooldown';
  exception when sqlstate 'PT429' then null;
  end;

  perform public.submit_score_attack_score(today, 'geometry', 5, 336, '計算好き', 1, 0, 1, other_device);
  perform public.submit_score_attack_score(today, 'geometry', 3, -20, '計算好き', 0, 1, 0, third_device);

  if (select array_agg(r.score) from public.get_score_attack_rankings(today, 'geometry', 3) as r)
       is distinct from array[1831, -20]
     or (select array_agg(r.score) from public.get_score_attack_rankings(today, 'geometry', 5) as r)
       is distinct from array[336]
     or exists (select 1 from public.get_score_attack_rankings(today, 'algebra', 5))
     or exists (select 1 from public.get_score_attack_rankings(today - 1, 'geometry', 3)) then
    raise exception 'Unexpected daily ranking';
  end if;

  if has_table_privilege('public.score_attack_ranking_entries', 'SELECT')
     or has_table_privilege('public.score_attack_ranking_entries', 'INSERT') then
    raise exception 'Anonymous callers can access the score attack table directly';
  end if;
end;
$$;

rollback;
