-- 특강 전용 학습일정표(2026-12-30). 날짜와 할 일은 신청 내용에서 그때그때 만들고, 여기에는 선생님이 적은 것만 둔다.
alter table public.special_signups
  add column if not exists student_id uuid references public.profiles(id) on delete set null;
update public.special_signups set student_id = word_student_id where student_id is null and word_student_id is not null;
create index if not exists special_signups_student_idx on public.special_signups (student_id) where student_id is not null;

create table if not exists public.special_plan_days (
  signup_id uuid not null references public.special_signups(id) on delete cascade,
  program text not null check (program in ('winter', 'word')),
  date date not null,
  study text not null default '',
  score text not null default '',
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (signup_id, program, date)
);
alter table public.special_plan_days enable row level security;
