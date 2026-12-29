-- 특강 문자 보낸 기록(솔라피, 2026-12-30). 신청 표처럼 RLS만 켜고 서버(service role)로만 읽고 쓴다.
create table if not exists public.special_sms_logs (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  season text not null,
  signup_id uuid references public.special_signups(id) on delete cascade,
  student_id uuid references public.profiles(id) on delete cascade,
  -- receipt 접수 안내 | alert 새 신청 알림 | notice 직접 보낸 안내
  kind text not null check (kind in ('receipt', 'alert', 'notice')),
  phone text not null,
  body text not null,
  ok boolean not null,
  error text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists special_sms_logs_idx on public.special_sms_logs (academy_id, season, created_at desc);
alter table public.special_sms_logs enable row level security;
