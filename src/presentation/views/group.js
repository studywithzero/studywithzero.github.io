import { errorMessage } from "../../application/errors.js";
import { upcomingDdays } from "../../application/groups.js";
import * as repo from "../../infrastructure/groups-repo.js";
import { escapeHtml, render } from "../dom.js";
import { editRule } from "../rule-editor.js";
import { showToast } from "../toast.js";
import { manageTab } from "./manage.js";
import { weekTab } from "./week.js";

const hours = value => {
    const n = Number(value);
    return `${Number.isInteger(n) ? n : n.toFixed(1)}h`;
};

// 예전 사이트처럼: 머리글 오른쪽 D-day 칩, 머리글 아래 점선 밑 규칙 칩 줄
function fillHeader(group, isAdmin, tab) {
    const ddays = upcomingDdays(group.group_ddays ?? []);
    document.getElementById("header-metrics").innerHTML = ddays.map(d => `
        <div class="study-chip">${escapeHtml(d.label)}: <span>${escapeHtml(d.text)}</span></div>`).join("");

    const manageUrl = `#/g/${escapeHtml(group.id)}/manage`;
    // 방장: 칩을 누르면 그 값만 고치는 작은 창 (연필은 글자 앞)
    const rule = (field, label, value) => isAdmin
        ? `<button type="button" class="rulebar-setting-button" data-rule="${field}"><i class="fa-solid fa-pen" aria-hidden="true"></i> ${label}: ${value}</button>`
        : `<span class="rulebar-setting-button is-static">${label}: ${value}</span>`;
    const rulebar = document.getElementById("header-rulebar");
    rulebar.innerHTML = `
        <p>
            ${group.wake_enabled ? rule("wake_time", "기상", String(group.wake_time).slice(0, 5)) : ""}
            ${rule("default_start_time", "시작", String(group.default_start_time).slice(0, 5))}
            ${rule("min_study_hours", "공부 시간", `${hours(group.min_study_hours)}+`)}
            ${group.bonus_enabled ? rule("bonus_hours", "상점 기준", `${hours(group.bonus_hours)}+`) : ""}
            ${rule("fine_unit", "벌금 단위", `₩${Number(group.fine_unit).toLocaleString()}`)}
            ${rule("day_off_limit", "Day Off", Number.isInteger(group.day_off_limit) ? `주 ${group.day_off_limit}번` : "제한 없음")}
            ${group.edit_mode === "admin_only" ? `<span class="rulebar-setting-button is-static">방장만 기록</span>` : ""}
            ${tab === "manage"
                ? `<a class="rulebar-setting-button rulebar-manage" href="#/g/${escapeHtml(group.id)}/week">‹ 장부로</a>`
                : `<a class="rulebar-setting-button rulebar-manage" href="${manageUrl}"><i class="fa-solid fa-gear" aria-hidden="true"></i> 그룹 관리</a>`}
        </p>`;
    rulebar.hidden = false;
    return rulebar;
}

export async function groupView(container, { session, params, flash, navigate }) {
    const $ = render(container, `<p class="auth-note">불러오는 중...</p>`);
    try {
        const [group, members] = await Promise.all([repo.getGroup(params.id), repo.getMembers(params.id)]);
        if (!group) {
            render(container, `
                <section class="auth-panel">
                    <h2 class="auth-title">그룹을 볼 수 없어요</h2>
                    <p class="auth-lead">그룹이 없어졌거나 멤버가 아니에요. 초대 링크로 다시 참여해 주세요.</p>
                    <nav class="auth-links"><a href="#/groups">홈으로</a></nav>
                </section>`);
            return;
        }
        const $page = render(container, `
            <section class="page-panel is-wide">
                <h2 class="group-title sr-only">${escapeHtml(group.name)}</h2>
                ${flash ? `<p class="auth-flash" role="status">${escapeHtml(flash)}</p>` : ""}
                <div data-tab></div>
            </section>`);
        const body = $page("[data-tab]");
        const myRole = members.find(m => m.user_id === session.user.id)?.role ?? "member";
        const rulebar = fillHeader(group, myRole === "admin", params.tab);
        // 관리 탭에서 바꾼 뒤 그룹 정보를 다시 불러와 그린다 (스크롤 위치 유지)
        const refresh = async message => {
            await groupView(container, { session, params, flash: "", navigate });
            if (message) showToast(message);
        };
        rulebar.querySelectorAll("[data-rule]").forEach(button =>
            button.addEventListener("click", () => editRule(group, button.dataset.rule, refresh)));
        const context = { group, members, me: { userId: session.user.id, role: myRole }, refresh, navigate };

        if (params.tab === "manage") manageTab(body, context);
        else await weekTab(body, context);
    } catch (error) {
        $("p").textContent = errorMessage(error);
    }
}
