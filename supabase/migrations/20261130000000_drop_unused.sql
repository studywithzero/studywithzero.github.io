-- 25단계: 화면에서 빠진 기능의 DB 정리

-- 공부 인증 (2026-11-29 화면에서 삭제)
alter table public.groups drop column cert_enabled;
alter table public.daily_records drop column cert_done;

-- 초대 코드 새로 만들기 (2026-11-28 화면에서 삭제)
drop function public.regenerate_invite_code(uuid);

-- 멤버별 요일 시작 시간 (그룹 공통 시작 시간만 쓴다). 정책도 함께 지워진다
drop table public.member_day_targets;
