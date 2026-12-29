-- 특강 문자 대기열(2026-12-30). 솔라피가 해외 서버 발송을 막아, 서버는 쌓기만 하고 학원 컴퓨터(scripts/sms-worker)가 보낸다.
alter table public.special_sms_logs
  -- wait 기다림 | sending 보내는 중(중간에 꺼지면 다시 보내지 않는다) | done 끝(ok·error 에 결과)
  add column if not exists state text not null default 'done' check (state in ('wait', 'sending', 'done')),
  add column if not exists subject text not null default '',
  add column if not exists ad boolean not null default false,
  add column if not exists sent_at timestamptz;
create index if not exists special_sms_logs_wait_idx on public.special_sms_logs (created_at) where state <> 'done';

-- 보내는 컴퓨터가 남기는 상태. 줄이 없으면 아직 설치 전이다.
create table if not exists public.special_sms_worker (
  academy_id uuid primary key references public.academies(id) on delete cascade,
  last_seen timestamptz not null default now(),
  alert_to text not null default '',
  balance numeric,
  problem text not null default ''
);
alter table public.special_sms_worker enable row level security;
