-- 2026-12-22 DB 메모리 부담 줄이기 (12-21 Nano 522 멈춤 → Micro → 12-22 Small 뒤 원인 정리)
--
-- 1) 수업자료함 목록: 지문마다 「분석·단어장·분석서가 있는지」만 보려고
--    analysis_json->0->>title 같은 경로를 읽었는데, Postgres 는 경로 하나를 읽을 때도
--    큰 jsonb 를 통째로 풀어 읽는다(목록 한 번에 평균 0.5초, 길면 3.2초).
--    저장할 때 DB가 알아서 채우는 작은 칸으로 바꾼다. 판정식은 화면 코드(load-library.ts)와 같다.
alter table public.lesson_material_projects
  add column if not exists has_analysis_flag boolean
    generated always as ((analysis_json -> 0 ->> 'title') is not null) stored,
  add column if not exists has_lesson_pack_flag boolean
    generated always as (
      coalesce(jsonb_typeof(lesson_pack_json -> 'vocab' -> 0), 'null') <> 'null'
      or coalesce(lesson_pack_json ->> 'headerLabel', '') ~ '\S'
    ) stored,
  add column if not exists has_analysis_report_flag boolean
    generated always as ((analysis_report_json -> 'sentences' -> 0 ->> 'itemId') is not null) stored;

-- 2) 세트별 단어 수: security invoker 라 단어 행마다 권한 검사(함수 호출)를 돌았다(평균 0.23초).
--    볼 수 있는 세트는 세트 표의 권한으로 한 번만 고르고, 세는 것은 공개 API 밖(private)에서.
--    단어 표 권한과 같게: 학생은 공개된 세트만 단어가 보인다.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;  -- 관리자 화면은 서버 계정으로 부른다(빠지면 옛 방식 1000줄 제한으로 0단어, 12-22)

create or replace function private.vocab_item_counts_raw(set_ids uuid[])
returns table(set_id uuid, item_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select vi.set_id, count(*)::bigint
  from public.vocab_items vi
  where vi.set_id = any(set_ids)
  group by vi.set_id;
$$;
revoke all on function private.vocab_item_counts_raw(uuid[]) from public, anon;
grant execute on function private.vocab_item_counts_raw(uuid[]) to authenticated, service_role;

create or replace function public.count_vocab_items_by_set_ids(set_ids uuid[])
returns table(set_id uuid, item_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select r.set_id, r.item_count
  from private.vocab_item_counts_raw(array(
    select vs.id
    from public.vocab_sets vs
    where vs.id = any(set_ids)
      and (vs.is_published = true or not (select public.is_student()))
  )) r;
$$;
grant execute on function public.count_vocab_items_by_set_ids(uuid[]) to authenticated;

-- 3) 듣기 목록의 세트별 문항 수·음성 없는 문항 수: 세트 600개면 문항 번호 1만여 줄을 쪽 나눠
--    1,000번 넘게 받아 셌다. DB 안에서 한 번에 센다. (권한은 부르는 사람 그대로)
create or replace function public.listening_set_question_stats(set_ids uuid[])
returns table(set_id uuid, question_count bigint, missing_audio_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select q.set_id,
         count(*)::bigint,
         (count(*) filter (where q.audio_url is null or q.audio_url = ''))::bigint
  from public.listening_questions q
  where q.set_id = any(set_ids)
  group by q.set_id;
$$;
grant execute on function public.listening_set_question_stats(uuid[]) to authenticated, service_role;

-- 4) 학원 가입 때 듣기 교재 복사: 세트마다 문항 80여 칸·음성 조각 전부를 JSON 으로 앱에 받았다가
--    다시 보내서(12-21 가입 두 곳 = 1,200세트) DB 메모리가 크게 흔들렸다. DB 안에서 바로 복사한다.
--    칸 목록은 표에서 읽으므로 칸이 늘어도 고칠 것 없음. 서버(service_role)만 부른다.
create or replace function public.clone_listening_set_contents(src_set_id uuid, dst_set_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  qcols text;
  qsel text;
  scols text;
  ssel text;
  n integer;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position),
         string_agg('q.' || quote_ident(column_name), ', ' order by ordinal_position)
    into qcols, qsel
  from information_schema.columns
  where table_schema = 'public' and table_name = 'listening_questions'
    and is_generated = 'NEVER'
    and column_name not in ('id', 'set_id', 'created_at', 'updated_at');

  select string_agg(quote_ident(column_name), ', ' order by ordinal_position),
         string_agg('s.' || quote_ident(column_name), ', ' order by ordinal_position)
    into scols, ssel
  from information_schema.columns
  where table_schema = 'public' and table_name = 'listening_question_segments'
    and is_generated = 'NEVER'
    and column_name not in ('id', 'question_id', 'created_at');

  drop table if exists pg_temp.clone_qmap;
  create temp table clone_qmap on commit drop as
    select q.id as old_id, gen_random_uuid() as new_id
    from public.listening_questions q
    where q.set_id = src_set_id;

  execute format(
    'insert into public.listening_questions (id, set_id, %s) '
    'select m.new_id, $1, %s from public.listening_questions q join clone_qmap m on m.old_id = q.id',
    qcols, qsel)
  using dst_set_id;
  get diagnostics n = row_count;

  execute format(
    'insert into public.listening_question_segments (question_id, %s) '
    'select m.new_id, %s from public.listening_question_segments s join clone_qmap m on m.old_id = s.question_id',
    scols, ssel);

  drop table clone_qmap;
  return n;
end;
$$;
revoke all on function public.clone_listening_set_contents(uuid, uuid) from public, anon, authenticated;
grant execute on function public.clone_listening_set_contents(uuid, uuid) to service_role;
