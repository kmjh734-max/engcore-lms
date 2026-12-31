-- 반에 배정된 단어장을 한 학생에게서만 빼기(선생님 2026-12-31).
-- 반 배정은 (단어장, 반)마다 한 줄뿐이라 그 줄을 지우면 반 전체에서 빠진다.
-- 여기 적힌 (학생, 단어장)은 배정이 있어도 그 학생에게만 보이지 않는다. 학생에게 다시 배정하면 지운다.
-- 읽기·쓰기는 서버(service role)로만 한다.
create table if not exists public.vocab_assignment_exclusions (
  student_id uuid not null references public.profiles(id) on delete cascade,
  set_id uuid not null references public.vocab_sets(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (student_id, set_id)
);

create index if not exists vocab_assignment_exclusions_set_idx
  on public.vocab_assignment_exclusions (set_id);

alter table public.vocab_assignment_exclusions enable row level security;

create or replace function public.student_assigned_vocab_set(set_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.vocab_assignments va
    where va.set_id = set_uuid
      and (
        va.student_id = auth.uid()
        or exists (
          select 1
          from public.class_students cs
          where cs.class_id = va.class_id
            and cs.student_id = auth.uid()
        )
      )
  )
  and not exists (
    select 1
    from public.vocab_assignment_exclusions ex
    where ex.set_id = set_uuid
      and ex.student_id = auth.uid()
  );
$$;
