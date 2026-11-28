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

// 머리글 오른쪽: D-day 칩 · [그룹 관리] (· [계정 관리]는 index.html). 규칙 칩 줄은 없앰
function fillHeader(group, tab) {
    const ddays = upcomingDdays(group.group_ddays ?? []);
    const onManage = tab === "manage";
    document.getElementById("header-metrics").innerHTML = ddays.map(d => `
        <div class="study-chip">${escapeHtml(d.label)} · <span>${escapeHtml(d.text)}</span></div>`).join("");
    document.getElementById("header-manage-slot").innerHTML = `
        <a id="header-manage" class="study-chip-button ${onManage ? "is-active" : ""}"
           href="#/g/${escapeHtml(group.id)}/${onManage ? "week" : "manage"}" ${onManage ? 'aria-current="page" title="다시 누르면 장부로"' : ""}>
            <i class="fa-solid fa-gear" aria-hidden="true"></i><span>그룹 관리</span></a>`;
}

export async function groupView(container, { session, params, flash, navigate }) {
    const $ = render(container, `<p class="auth-note">불러오는 중...</p>`);
    try {
        const [group, members] = await Promise.all([repo.getGroup(params.id), repo.getMembers(params.id)]);
        if (!group) {
            render(container, `
                <section class="auth-panel">
                    <h2 class="auth-title">그룹을 볼 수 없어요</h2>
                    <p class="auth-lead">그룹이 없어졌거나 멤버가 아니에요. 초대 코드로 다시 참여해 주세요.</p>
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
        fillHeader(group, params.tab);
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
