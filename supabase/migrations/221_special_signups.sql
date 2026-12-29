-- 방학 특강 신청(정수학원, 2026-12-29)
-- 전단지 QR·문자 링크로 로그인 없이 신청을 받는다. 어휘 진단(184)과 같이 RLS만 켜고 정책은 두지 않는다 —
-- 브라우저는 직접 읽고 쓸 수 없고, 서버가 확인한 뒤 service role로만 읽고 쓴다.

create table if not exists public.special_signups (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  -- 어느 특강 묶음인지: '2027-winter'
  season text not null,
  student_name text not null,
  school text not null default '',
  grade text not null,
  student_phone text not null default '',
  parent_phone text not null,
  -- 신청한 사람: parent | student
  applicant text not null check (applicant in ('parent', 'student')),
  -- [{key:'word', time:'9', book:'...'}] 꼴. 신청할 때 고른 것을 그대로 둔다.
  programs jsonb not null,
  memo text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'confirmed', 'canceled')),
  staff_memo text not null default '',
  agreed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists special_signups_list_idx on public.special_signups (academy_id, season, created_at desc);

-- 신청 받기 켜기·끄기와 마감한 특강. 줄이 없으면 모두 받는 중.
create table if not exists public.special_signup_settings (
  academy_id uuid not null references public.academies(id) on delete cascade,
  season text not null,
  is_open boolean not null default true,
  closed_programs text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (academy_id, season)
);

alter table public.special_signups enable row level security;
alter table public.special_signup_settings enable row level security;
