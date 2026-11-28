-- 22단계: 공부 시작 시간 켜고 끄기, 공부 인증(○/X만) 추가

alter table public.groups
    add column start_enabled boolean not null default true,
    add column cert_enabled  boolean not null default false;

alter table public.daily_records
    add column cert_done boolean;

grant update (start_enabled, cert_enabled) on public.groups to authenticated;
