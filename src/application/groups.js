import { formatDday, getDday, parseDateKey } from "../domain/dates.js";

// DB의 generate_invite_code와 같은 글자 집합 (헷갈리는 0/O/1/I 제외)
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** 초대 코드나 초대 링크(문장 속 링크 포함)에서 코드를 꺼낸다. 형식이 맞지 않으면 null */
export function parseInviteCode(input) {
    const text = String(input ?? "").trim();
    const fromLink = text.match(/#\/join\/([A-Za-z0-9]+)/);
    const candidate = (fromLink ? fromLink[1] : text.replace(/\s+/g, "")).toUpperCase();
    return CODE.test(candidate) ? candidate : null;
}

export function defaultNickname(user) {
    if (!user) return "";
    const name = user.user_metadata?.full_name || user.user_metadata?.name || (user.email ?? "").split("@")[0];
    return name.slice(0, 20);
}

export function upcomingDdays(ddays, today = new Date()) {
    return [...ddays]
        .sort((a, b) => a.target_date.localeCompare(b.target_date))
        .map(d => ({ label: d.label, text: formatDday(getDday(parseDateKey(d.target_date), today)) }));
}

/**
 * 그룹 칩 순서: 저장된 순서(그룹 id 목록)대로, 저장에 없는 그룹(새로 들어간 그룹)은 원래 순서(가입순)대로 뒤에 붙인다.
 * 이미 나간 그룹의 id가 저장돼 있어도 무시한다.
 */
export function orderGroups(groups, savedOrder) {
    const rank = new Map((Array.isArray(savedOrder) ? savedOrder : []).map((id, index) => [id, index]));
    return groups
        .map((group, index) => ({ group, index }))
        .sort((a, b) => {
            const ra = rank.has(a.group.id) ? rank.get(a.group.id) : Infinity;
            const rb = rank.has(b.group.id) ? rank.get(b.group.id) : Infinity;
            return ra === rb ? a.index - b.index : ra - rb;
        })
        .map(item => item.group);
}

/** 목록에서 from 위치의 항목을 to 위치로 옮긴 새 목록 */
export function moveItem(list, from, to) {
    const next = [...list];
    if (from < 0 || from >= next.length) return next;
    const [item] = next.splice(from, 1);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
    return next;
}
