-- 단어특강 자동 배정 기록(2026-12-30): 어느 계정에 어느 책을 넣었는지, 못 넣었으면 까닭
alter table public.special_signups
  add column if not exists word_student_id uuid references public.profiles(id) on delete set null,
  add column if not exists word_book text not null default '',
  add column if not exists word_note text not null default '';

-- 신청하는 분(학부모·학생)은 나누어 묻지 않는다
alter table public.special_signups alter column applicant drop not null;
