-- 2026-12-22 듣기 교재는 원본 하나만: 정수학원(jeongsu)의 잠긴 세트를 모든 학원이 함께 본다.
-- 전에는 학원이 가입할 때마다 600세트(문항·음성 조각)를 통째로 복사해 19곳 × 600 = 듣기 자료의 95%가
-- 사본이었다(그 사본들은 배정·시험·받아쓰기 한 번도 안 씀). 12-21 가입 두 곳 날 DB 522.
--
-- 원칙
--  * 「함께 보는 교재」 = academy_id 가 정수학원이고 is_locked 인 세트.
--  * 다른 학원 선생님·관리자는 읽기와 배정만. 고치기·음성 만들기·지우기는 정수학원만(앱에서도 막음).
--  * 학생 권한은 원래 배정 기준이라 학원과 무관 — 그대로.
--  * 배정(listening_assignments)은 세트의 학원이 아니라 학생·반의 학원으로 가른다
--    (세트를 함께 쓰니 세트 학원으로 가르면 정수학원 관리자에게 다른 학원 배정이 보인다).

create or replace function public.listening_template_academy_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.academies where slug = 'jeongsu' limit 1;
$$;
grant execute on function public.listening_template_academy_id() to authenticated, service_role;

create or replace function public.is_shared_listening_set(set_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.listening_sets s
    where s.id = set_uuid
      and coalesce(s.is_locked, false)
      and s.academy_id = public.listening_template_academy_id()
  );
$$;
grant execute on function public.is_shared_listening_set(uuid) to authenticated, service_role;

-- 읽기: 선생님·학원 관리자 ------------------------------------------------------------
drop policy if exists "Staff read shared curriculum listening_sets" on public.listening_sets;
create policy "Staff read shared curriculum listening_sets"
  on public.listening_sets for select
  using (
    ((select public.is_teacher()) or (select public.is_academy_admin()))
    and coalesce(is_locked, false)
    and academy_id = (select public.listening_template_academy_id())
  );

drop policy if exists "Staff read shared curriculum listening_questions" on public.listening_questions;
create policy "Staff read shared curriculum listening_questions"
  on public.listening_questions for select
  using (
    ((select public.is_teacher()) or (select public.is_academy_admin()))
    and public.is_shared_listening_set(set_id)
  );

drop policy if exists "Staff read shared curriculum listening segments" on public.listening_question_segments;
create policy "Staff read shared curriculum listening segments"
  on public.listening_question_segments for select
  using (
    ((select public.is_teacher()) or (select public.is_academy_admin()))
    and exists (
      select 1 from public.listening_questions q
      where q.id = listening_question_segments.question_id
        and public.is_shared_listening_set(q.set_id)
    )
  );

drop policy if exists "Staff read shared curriculum listening folders" on public.listening_set_folders;
create policy "Staff read shared curriculum listening folders"
  on public.listening_set_folders for select
  using (
    ((select public.is_teacher()) or (select public.is_academy_admin()))
    and academy_id = (select public.listening_template_academy_id())
    and exists (
      select 1 from public.listening_sets s
      where s.folder_id = listening_set_folders.id
        and coalesce(s.is_locked, false)
        and s.academy_id = listening_set_folders.academy_id
    )
  );

-- 배정: 학생·반의 학원으로 가른다 ---------------------------------------------------
create or replace function public.listening_assignment_in_my_academy(p_student_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (p_student_id is not null and exists (
      select 1 from public.profiles p
      where p.id = p_student_id and p.academy_id = public.current_user_academy_id()
    ))
    or
    (p_class_id is not null and exists (
      select 1 from public.classes c
      where c.id = p_class_id and c.academy_id = public.current_user_academy_id()
    ));
$$;
grant execute on function public.listening_assignment_in_my_academy(uuid, uuid) to authenticated;

drop policy if exists "Admins manage listening_assignments" on public.listening_assignments;
create policy "Admins manage listening_assignments"
  on public.listening_assignments for all
  using (
    (select public.is_super_admin())
    or (
      (select public.is_academy_admin())
      and public.listening_assignment_in_my_academy(student_id, class_id)
      and exists (
        select 1 from public.listening_sets ls
        where ls.id = listening_assignments.set_id
          and (ls.academy_id = (select public.current_user_academy_id())
               or public.is_shared_listening_set(ls.id))
      )
    )
  )
  with check (
    (select public.is_super_admin())
    or (
      (select public.is_academy_admin())
      and public.listening_assignment_in_my_academy(student_id, class_id)
      and exists (
        select 1 from public.listening_sets ls
        where ls.id = listening_assignments.set_id
          and (ls.academy_id = (select public.current_user_academy_id())
               or public.is_shared_listening_set(ls.id))
      )
    )
  );

drop policy if exists "Teachers select listening_assignments for own sets" on public.listening_assignments;
create policy "Teachers select listening_assignments for own sets"
  on public.listening_assignments for select
  using (
    (select public.is_teacher())
    and (public.teacher_can_read_listening_set(set_id) or public.is_shared_listening_set(set_id))
    and public.listening_assignment_in_my_academy(student_id, class_id)
  );

drop policy if exists "Teachers insert listening_assignments for own sets" on public.listening_assignments;
create policy "Teachers insert listening_assignments for own sets"
  on public.listening_assignments for insert
  with check (
    (select public.is_teacher())
    and (public.teacher_can_read_listening_set(set_id) or public.is_shared_listening_set(set_id))
    and public.listening_assignment_in_my_academy(student_id, class_id)
  );

drop policy if exists "Teachers delete listening_assignments for own sets" on public.listening_assignments;
create policy "Teachers delete listening_assignments for own sets"
  on public.listening_assignments for delete
  using (
    (select public.is_teacher())
    and (public.teacher_can_read_listening_set(set_id) or public.is_shared_listening_set(set_id))
    and public.listening_assignment_in_my_academy(student_id, class_id)
  );
