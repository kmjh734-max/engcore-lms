-- 특강 전용 학습일정표의 「완료」 체크(2026-12-30). 잉코어 종합테스트 합격은 저절로 완료로 보이므로 여기에는 선생님이 찍은 것만 둔다.
alter table public.special_plan_days add column if not exists done boolean not null default false;
