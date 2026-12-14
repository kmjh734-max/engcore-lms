-- 2027 본수업 교재(드라이브 「본 수업 자료 (2027)」)를 교재 목차에 넣고, 단원마다 뽑을 자료(PDF)를 붙인다.
-- 학습일정표에서 교재를 고르고 단원을 찍으면 그 단원 자료(테스트지·학습지·정답)를 바로 뽑는다(선생님 2026-12-14).

-- 교재: 어느 묶음에서 왔는지(catalog_key 가 있으면 2027 본수업 교재), 분류·시리즈·차례
alter table public.textbooks
  add column if not exists catalog_key text,
  add column if not exists series text,
  add column if not exists category text,
  add column if not exists unit_label text,
  add column if not exists sort_index int not null default 0;

create unique index if not exists textbooks_catalog_key_uniq
  on public.textbooks (academy_id, catalog_key) where catalog_key is not null;

-- 단원: 번호·짧은 이름(「CH03」「Unit 09」)과 앱 안 자료 연결(어구독 주차 등)
alter table public.textbook_units
  add column if not exists code text,
  add column if not exists unit_no int,
  add column if not exists app_link jsonb;

-- 단원 자료: 단원 하나에 여러 개. 누적 테스트처럼 여러 단원에 걸친 것은 unit_id 없이 unit_from~unit_to.
create table if not exists public.textbook_materials (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks(id) on delete cascade,
  unit_id uuid references public.textbook_units(id) on delete cascade,
  unit_from int,
  unit_to int,
  -- book(본교재·본문) · worksheet(학습지·연습지) · test(테스트지·문제지) · cumulative(누적 테스트) · answer(정답·교사용)
  kind text not null check (kind in ('book', 'worksheet', 'test', 'cumulative', 'answer')),
  label text not null,
  is_answer boolean not null default false,
  storage_path text not null,
  -- 드라이브 원본 자리(다시 불러올 때 맞춰 보는 열쇠)
  source_path text not null,
  bytes bigint,
  page_count int,
  order_index int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (textbook_id, source_path)
);

create index if not exists textbook_materials_unit_idx on public.textbook_materials (unit_id, order_index);
create index if not exists textbook_materials_book_idx on public.textbook_materials (textbook_id, order_index);

alter table public.textbook_materials enable row level security;
-- 서비스 키로만 읽고 쓴다(교재 원본 파일이라 학생·다른 학원에 열지 않음). 정책 없음 = 클라이언트 접근 없음.

-- 자료 파일 버킷(비공개). 내려받기는 서버가 짧은 서명 주소로만 준다.
insert into storage.buckets (id, name, public)
values ('textbook-materials', 'textbook-materials', false)
on conflict (id) do nothing;
