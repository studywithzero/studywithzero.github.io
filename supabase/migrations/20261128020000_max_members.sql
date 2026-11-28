-- 23단계: 그룹 인원 제한 (비우면 제한 없음)

alter table public.groups
    add column max_members smallint check (max_members between 2 and 50);

grant update (max_members) on public.groups to authenticated;

-- 초대 코드로 가입: 인원이 다 찼으면 거절
create or replace function public.join_group(p_code text, p_nickname text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
    uid uuid := public.require_uid();
    gid uuid;
    lim smallint;
begin
    select id, max_members into gid, lim from public.groups where invite_code = upper(btrim(p_code));
    if gid is null then
        raise exception 'invalid_invite_code';
    end if;

    if exists (select 1 from public.group_members where group_id = gid and user_id = uid) then
        return gid;
    end if;

    if lim is not null and (select count(*) from public.group_members where group_id = gid) >= lim then
        raise exception 'group_full';
    end if;

    insert into public.group_members (group_id, user_id, role, nickname, sort_order)
    values (
        gid, uid, 'member', public.clean_nickname(p_nickname),
        coalesce((select max(sort_order) + 1 from public.group_members where group_id = gid), 0)
    );
    return gid;
end;
$$;

-- 미리보기에 최대 인원도 (가입 전에 꽉 찼는지 알 수 있게)
drop function public.preview_invite(text);
create function public.preview_invite(p_code text) returns table (group_id uuid, group_name text, member_count bigint, max_members smallint)
language sql stable security definer set search_path = ''
as $$
    select g.id, g.name, (select count(*) from public.group_members m where m.group_id = g.id), g.max_members
    from public.groups g
    where g.invite_code = upper(btrim(p_code)) and auth.uid() is not null;
$$;
revoke execute on function public.preview_invite(text) from public, anon;
grant execute on function public.preview_invite(text) to authenticated;
