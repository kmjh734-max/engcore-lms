-- 학습일정표 저장을 한 번에(2026-12-16)
-- 여러 선생님이 한 계정으로 같은 일정표를 거의 동시에 저장하면
-- 「지우기 → 넣기」가 엇갈려 줄이 두 벌로 늘거나 한쪽이 사라질 수 있었다.
-- 일정표 줄을 잠그고 지우기·넣기를 한 트랜잭션에서 끝낸다.

create or replace function public.save_study_plan_rows(
  p_plan_id uuid,
  p_sessions_per_week int,
  p_session_dates jsonb,
  p_attendance jsonb,
  p_rows jsonb
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  -- 같은 일정표 저장은 차례로(먼저 온 저장이 끝날 때까지 기다린다)
  perform 1 from public.study_plans where id = p_plan_id for update;
  if not found then
    raise exception '일정표가 없어요';
  end if;

  update public.study_plans
     set sessions_per_week = p_sessions_per_week,
         session_dates = coalesce(p_session_dates, session_dates),
         attendance = coalesce(p_attendance, attendance),
         updated_at = now()
   where id = p_plan_id;

  delete from public.study_plan_rows where plan_id = p_plan_id;

  insert into public.study_plan_rows (plan_id, week, area, textbook, order_index, entries)
  select p_plan_id,
         (r->>'week')::int,
         r->>'area',
         r->>'textbook',
         coalesce((r->>'order_index')::int, 0),
         coalesce(r->'entries', '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as r;

  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.save_study_plan_rows(uuid, int, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_study_plan_rows(uuid, int, jsonb, jsonb, jsonb) to service_role;
