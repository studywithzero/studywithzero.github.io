import { errorMessage } from "../../application/errors.js";
import { upcomingDdays } from "../../application/groups.js";
import * as repo from "../../infrastructure/groups-repo.js";
import { escapeHtml, render } from "../dom.js";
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
    const rule = (label, value) => isAdmin
        ? `<a class="rulebar-setting-button" href="${manageUrl}">${label}: ${value} <i class="fa-solid fa-pen" aria-hidden="true"></i></a>`
        : `<span class="rulebar-setting-button is-static">${label}: ${value}</span>`;
    const rulebar = document.getElementById("header-rulebar");
    rulebar.innerHTML = `
        <p>
            ${rule("Start", String(group.default_start_time).slice(0, 5))}
            ${rule("Study", `${hours(group.min_study_hours)}+`)}
            ${group.bonus_enabled ? rule("Bonus", `${hours(group.bonus_hours)}+`) : ""}
            ${rule("Fine", `₩${Number(group.fine_unit).toLocaleString()}`)}
            ${group.edit_mode === "admin_only" ? `<span class="rulebar-setting-button is-static">Admins check</span>` : ""}
            ${tab === "manage"
                ? `<a class="rulebar-setting-button rulebar-manage" href="#/g/${escapeHtml(group.id)}/week">‹ Ledger</a>`
                : `<a class="rulebar-setting-button rulebar-manage" href="${manageUrl}"><i class="fa-solid fa-gear" aria-hidden="true"></i> Manage</a>`}
        </p>`;
    rulebar.hidden = false;
}

export async function groupView(container, { session, params, flash, navigate }) {
    const $ = render(container, `<p class="auth-note">Loading...</p>`);
    try {
        const [group, members] = await Promise.all([repo.getGroup(params.id), repo.getMembers(params.id)]);
        if (!group) {
            render(container, `
                <section class="auth-panel">
                    <h2 class="auth-title">Can't open this group</h2>
                    <p class="auth-lead">The group was deleted or you're no longer a member. Join again with an invite link.</p>
                    <nav class="auth-links"><a href="#/groups">Home</a></nav>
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
        fillHeader(group, myRole === "admin", params.tab);
        // 관리 탭에서 바꾼 뒤 그룹 정보를 다시 불러와 그린다 (스크롤 위치 유지)
        const refresh = async message => {
            await groupView(container, { session, params, flash: "", navigate });
            if (message) showToast(message);
        };
        const context = { group, members, me: { userId: session.user.id, role: myRole }, refresh, navigate };

        if (params.tab === "manage") manageTab(body, context);
        else await weekTab(body, context);
    } catch (error) {
        $("p").textContent = errorMessage(error);
    }
}
