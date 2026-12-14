-- 교재 단원의 「배우는 내용」(천일문 CH03 → UNIT 11 can/may · UNIT 12 must/should …).
-- 학습일정표에서 단원을 고르면 진도 칸에 같이 들어가 학생이 그날 무엇을 하는지 알 수 있게(선생님 2026-12-14).
alter table public.textbook_units add column if not exists detail text;
