-- 18단계: Day Off 주간 횟수 제한 + 기상 시간(선택)

-- 그룹 규칙: Day Off 주당 횟수(비우면 제한 없음), 기상 시간 사용 여부와 시각
alter table public.groups
    add column day_off_limit smallint check (day_off_limit between 0 and 7),
    add column wake_enabled  boolean not null default false,
    add column wake_time     time not null default '07:00';

-- 날마다 기상 체크 (기상 시간을 켠 그룹에서만 쓴다)
alter table public.daily_records
    add column wake_done boolean;

-- 방장이 새 규칙 칸도 바꿀 수 있게 (groups는 칸마다 수정 권한을 준다)
grant update (day_off_limit, wake_enabled, wake_time) on public.groups to authenticated;

-- 같은 주(월~일)에 Day Off가 그룹의 주당 횟수를 넘으면 거절
create function public.check_day_off_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
    lim smallint;
    monday date;
    used integer;
begin
    if not new.is_day_off then
        return new;
    end if;
    select day_off_limit into lim from public.groups where id = new.group_id;
    if lim is null then
        return new;
    end if;
    monday := new.date - (extract(isodow from new.date)::integer - 1);
    select count(*) into used
    from public.daily_records
    where group_id = new.group_id
      and user_id = new.user_id
      and is_day_off
      and date between monday and monday + 6
      and date <> new.date;
    if used + 1 > lim then
        raise exception 'day_off_limit';
    end if;
    return new;
end;
$$;

create trigger daily_records_day_off_limit
    before insert or update of is_day_off on public.daily_records
    for each row execute function public.check_day_off_limit();
