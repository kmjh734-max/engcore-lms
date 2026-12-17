-- 그만두는 학생 마무리 리포트 학부모 링크(2026-12-17)
-- 그만두는 학생은 잉코어 계정이 없을 수 있어 shared_reports(student_id 필수)를 못 쓴다.
-- 이름과 리포트 내용(jsonb)만 담는다. 클라이언트 직접 접근 없음 — 서버(service role)만.

create table if not exists public.farewell_shared_reports (
  id uuid primary key default gen_random_uuid(),
  token text unique not null,
  academy_id uuid not null references public.academies(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  student_name text not null,
  report_data jsonb not null,
  parent_message text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists farewell_shared_reports_academy_idx
  on public.farewell_shared_reports(academy_id, created_at desc);

alter table public.farewell_shared_reports enable row level security;
