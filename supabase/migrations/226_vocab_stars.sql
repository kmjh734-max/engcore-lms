-- 단어 별표(2026-12-30): 학생이 모르는 단어에 별표를 치고 그 단어만 따로 5단계로 연습한다.
-- 정식 진행·점수(vocab_stage_progress)와는 따로 둔다. 쓰기는 서버(본인·배정 확인 뒤 service role)로만 한다.
create table if not exists public.vocab_stars (
  student_id uuid not null references public.profiles(id) on delete cascade,
  item_id uuid not null references public.vocab_items(id) on delete cascade,
  set_id uuid not null references public.vocab_sets(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, item_id)
);

create index if not exists vocab_stars_student_set_idx on public.vocab_stars (student_id, set_id);
create index if not exists vocab_stars_item_idx on public.vocab_stars (item_id);
create index if not exists vocab_stars_set_idx on public.vocab_stars (set_id);

alter table public.vocab_stars enable row level security;

drop policy if exists "Students select own vocab_stars" on public.vocab_stars;
create policy "Students select own vocab_stars"
  on public.vocab_stars for select
  using (student_id = auth.uid());
