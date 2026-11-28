import { errorMessage } from "../../application/errors.js";
import * as repo from "../../infrastructure/groups-repo.js";
import { escapeHtml, handleSubmit, render } from "../dom.js";
import { confirmModal, openModal } from "../modals.js";
import { editModeLabel, editRule, toggleRule } from "../rule-editor.js";
import { showToast } from "../toast.js";
import { bindInvitePanel, invitePanel } from "./groups.js";

const time = value => String(value ?? "").slice(0, 5);
const hoursText = value => `${Number(value)}시간`;
const CHEVRON = `<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>`;

// 설정 목록 한 줄: 왼쪽 이름 · 오른쪽 값. 방장이면 눌러서 작은 창으로 고친다
// 줄 맨 왼쪽 자리: 선 아이콘 (켜고 끄는 줄은 이 자리에 스위치)
const iconCell = icon => `<span class="setting-icon" aria-hidden="true"><i class="${icon}"></i></span>`;

function settingRow(field, label, value, editable, { sub = false, icon = "" } = {}) {
    const cls = `setting-row ${sub ? "is-sub" : ""}`;
    const lead = icon ? iconCell(icon) : "";
    return editable
        ? `<button type="button" class="${cls}" data-edit="${field}">${lead}<span class="setting-label">${label}</span><span class="setting-value">${escapeHtml(value)} ${CHEVRON}</span></button>`
        : `<div class="${cls} is-static">${lead}<span class="setting-label">${label}</span><span class="setting-value">${escapeHtml(value)}</span></div>`;
}

// 켜고 끌 수 있는 줄: 맨 왼쪽 스위치 · 이름 · 오른쪽 값(누르면 작은 창). 필수 항목은 스위치 자리만 비워 맞춘다.
// toggle: 켜고 끄는 칸 이름(null이면 필수), field: 값을 고치는 칸 이름(null이면 값 없음 – 공부 인증)
function ruleRow({ toggle, locked = false, on = true, field, label, name = label, value, editable }) {
    // name: 화면 읽기용 이름. locked: 항상 켜져 있는 필수 항목 (끄려 하면 안내만)
    const sw = locked
        ? `<input type="checkbox" class="switch is-small is-locked" data-locked="${escapeHtml(name)}" checked ${editable ? "" : "disabled"} aria-label="${escapeHtml(name)} (항상 사용)">`
        : toggle
            ? `<input type="checkbox" class="switch is-small" data-toggle="${toggle}" ${on ? "checked" : ""} ${editable ? "" : "disabled"} aria-label="${escapeHtml(name)} 사용">`
            : `<span class="switch-spacer" aria-hidden="true"></span>`;
    const shown = on ? value : "사용 안 함";
    const body = field && editable && on
        ? `<button type="button" class="setting-main" data-edit="${field}"><span class="setting-label">${label}</span><span class="setting-value">${escapeHtml(shown)} ${CHEVRON}</span></button>`
        : `<span class="setting-main"><span class="setting-label">${label}</span><span class="setting-value">${field || !on ? escapeHtml(shown) : ""}</span></span>`;
    return `<div class="setting-row has-switch ${on ? "" : "is-off"}">${sw}${body}</div>`;
}

function rulesSection(group, isAdmin) {
    const fine = `₩${Number(group.fine_unit).toLocaleString()} / 점`;
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">그룹</h3>
            <div class="settings-list">
                ${settingRow("name", "그룹 이름", group.name, isAdmin, { icon: "fa-regular fa-pen-to-square" })}
                ${settingRow("edit_mode", "기록 권한", editModeLabel(group.edit_mode), isAdmin, { icon: "fa-regular fa-id-badge" })}
            </div>
        </section>
        <section class="manage-section">
            <h3 class="auth-subtitle">벌점</h3>
            <div class="settings-list">
                ${ruleRow({ locked: true, field: "min_study_hours", label: "최소 공부 시간", value: hoursText(group.min_study_hours), editable: isAdmin })}
                ${ruleRow({ toggle: "start_enabled", on: group.start_enabled !== false, field: "default_start_time", label: "공부 시작 시간", value: time(group.default_start_time), editable: isAdmin })}
                ${ruleRow({ toggle: "wake_enabled", on: group.wake_enabled === true, field: "wake_time", label: "기상", value: time(group.wake_time), editable: isAdmin })}
                ${ruleRow({ toggle: "cert_enabled", on: group.cert_enabled === true, field: null, label: "공부 인증", value: "", editable: isAdmin })}
            </div>
        </section>
        <section class="manage-section">
            <h3 class="auth-subtitle">상점</h3>
            <div class="settings-list">
                ${ruleRow({ toggle: "bonus_enabled", on: group.bonus_enabled !== false, field: "bonus_hours", label: "공부 시간", value: `${hoursText(group.bonus_hours)} 이상`, editable: isAdmin })}
            </div>
        </section>
        <section class="manage-section">
            <h3 class="auth-subtitle">상벌금 · Day Off</h3>
            <div class="settings-list">
                ${settingRow("fine_unit", "상벌금 단위", fine, isAdmin, { icon: "fa-solid fa-won-sign" })}
                ${settingRow("day_off_limit", "Day Off", Number.isInteger(group.day_off_limit) ? `주 ${group.day_off_limit}번` : "제한 없음", isAdmin, { icon: "fa-regular fa-moon" })}
            </div>
            ${isAdmin ? "" : `<p class="auth-note">규칙은 방장이 바꿀 수 있어요.</p>`}
        </section>`;
}

// 디데이는 그룹당 하나만 (있으면 삭제 후 새로 추가)
function ddaySection(group) {
    const ddays = [...(group.group_ddays ?? [])].sort((a, b) => a.target_date.localeCompare(b.target_date));
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">디데이</h3>
            <div class="settings-list">
                ${ddays.map(d => `
                <div class="setting-row is-static">
                    ${iconCell("fa-regular fa-calendar")}
                    <span class="setting-label">${escapeHtml(d.label)} <span class="auth-note">${escapeHtml(d.target_date)}</span></span>
                    <button type="button" class="text-button is-danger" data-action="dday-delete" data-id="${d.id}">삭제</button>
                </div>`).join("")}
                ${ddays.length < 1 ? `
                <form class="setting-row dday-add" data-form="dday" novalidate>
                    ${iconCell("fa-regular fa-calendar-plus")}
                    <input name="label" maxlength="20" required placeholder="이름 (예: 수능)" aria-label="디데이 이름">
                    <input name="date" type="date" required aria-label="디데이 날짜">
                    <button type="submit" class="text-button">추가</button>
                </form>` : ""}
            </div>
            <p class="auth-error" data-dday-error role="alert"></p>
        </section>`;
}

function memberSection(members, me, isAdmin) {
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">멤버 ${members.length}명</h3>
            <ul class="member-list settings-list">${members.map((m, i) => `
                <li class="member-item">
                    <span class="member-name">${escapeHtml(m.nickname)}${m.user_id === me.userId ? ` <span class="auth-note">(나)</span>` : ""}
                        ${m.role === "admin" ? `<span class="role-badge" role="img" aria-label="방장" title="방장"><i class="fa-solid fa-crown" aria-hidden="true"></i></span>` : ""}</span>
                    ${isAdmin ? `
                    <span class="member-actions">
                        <button type="button" class="text-button" data-action="move" data-index="${i}" data-step="-1" ${i === 0 ? "disabled" : ""} aria-label="위로">↑</button>
                        <button type="button" class="text-button" data-action="move" data-index="${i}" data-step="1" ${i === members.length - 1 ? "disabled" : ""} aria-label="아래로">↓</button>
                        ${m.user_id !== me.userId ? `
                            ${m.role === "admin"
                                ? `<button type="button" class="text-button" data-action="demote" data-user="${m.user_id}">방장 해제</button>`
                                : `<button type="button" class="text-button" data-action="promote" data-user="${m.user_id}">방장 지정</button>
                                   <button type="button" class="text-button" data-action="transfer" data-user="${m.user_id}">방장 넘기기</button>`}
                            <button type="button" class="text-button is-danger" data-action="remove" data-user="${m.user_id}">내보내기</button>` : ""}
                    </span>` : ""}
                </li>`).join("")}
            </ul>
            ${isAdmin ? `<p class="auth-note">↑↓로 장부의 카드 순서를 바꿀 수 있어요. 방장은 여러 명 둘 수 있어요.</p>` : ""}
        </section>`;
}

function mySection(meMember) {
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">나</h3>
            <div class="settings-list">
                <button type="button" class="setting-row" data-action="nickname">
                    ${iconCell("fa-regular fa-user")}
                    <span class="setting-label">닉네임</span><span class="setting-value">${escapeHtml(meMember?.nickname ?? "")} ${CHEVRON}</span>
                </button>
                <button type="button" class="setting-row is-danger" data-action="leave">${iconCell("fa-solid fa-arrow-right-from-bracket")}<span class="setting-label">그룹 나가기</span></button>
            </div>
        </section>`;
}

export function manageTab(body, { group, members, me, refresh, navigate }) {
    const isAdmin = me.role === "admin";
    const meMember = members.find(m => m.user_id === me.userId);
    // 친구 초대는 맨 아래에 둔다
    const $ = render(body, `<div class="manage-page is-airy">
        <header class="manage-top">
            <a class="manage-back" href="#/g/${escapeHtml(group.id)}/week" aria-label="장부로"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></a>
            <h2>그룹 관리</h2>
        </header>
        ${rulesSection(group, isAdmin)}
        ${isAdmin ? ddaySection(group) : ""}
        ${memberSection(members, me, isAdmin)}
        ${mySection(meMember)}
        <section class="manage-section" id="invite">
            <h3 class="auth-subtitle">친구 초대</h3>
            ${invitePanel(group.invite_code)}
            ${isAdmin ? `<button type="button" class="text-button" data-action="regenerate">초대 코드 새로 만들기</button>` : ""}
        </section></div>`);
    bindInvitePanel($, group.invite_code);

    // 설정 줄: 누르면 작은 창, 스위치는 바로 저장
    for (const row of body.querySelectorAll("[data-edit]")) {
        row.addEventListener("click", () => editRule(group, row.dataset.edit, refresh));
    }
    // 필수 항목 스위치: 끄려 하면 되돌리고 안내
    for (const locked of body.querySelectorAll("[data-locked]")) {
        locked.addEventListener("change", () => {
            locked.checked = true;
            showToast(`${locked.dataset.locked}은 끌 수 없어요.`);
        });
    }
    for (const toggle of body.querySelectorAll("[data-toggle]")) {
        toggle.addEventListener("change", () => toggleRule(group, toggle.dataset.toggle, toggle.checked, refresh));
    }

    const ddayForm = $("[data-form=dday]");
    if (ddayForm) {
        handleSubmit(ddayForm, {
            errorBox: $("[data-dday-error]"),
            toMessage: errorMessage,
            onSubmit: async data => {
                const label = String(data.get("label")).trim();
                const date = data.get("date");
                if (!label || !date) throw { userMessage: "이름과 날짜를 입력해 주세요." };
                await repo.addDday(group.id, label, date);
                await refresh("디데이를 추가했어요.");
            },
        });
    }

    const nameOf = userId => members.find(m => m.user_id === userId)?.nickname ?? "";

    body.onclick = async event => {
        const button = event.target.closest("button[data-action]");
        if (!button || button.disabled) return;
        const { action, user } = button.dataset;
        try {
            if (action === "nickname") {
                const nickname = await openModal({
                    title: "닉네임",
                    body: `<div class="setting-picker-row"><input class="setting-number-input is-wide" data-nickname-input maxlength="20" value="${escapeHtml(members.find(m => m.user_id === me.userId)?.nickname ?? "")}"></div>`,
                    read: panel => panel.querySelector("[data-nickname-input]").value.trim(),
                    onOpen: panel => {
                        const input = panel.querySelector("[data-nickname-input]");
                        input.addEventListener("keydown", e => { if (e.key === "Enter") panel.querySelector("[data-ok]").click(); });
                        input.focus();
                        input.select();
                    },
                });
                if (nickname === null) return;
                if (!nickname) throw { message: "invalid_nickname" };
                await repo.updateNickname(group.id, me.userId, nickname);
                await refresh("닉네임을 바꿨어요.");
            } else if (action === "regenerate") {
                if (!await confirmModal("초대 코드 새로 만들기", "지금까지 알려 준 초대 코드는 더 이상 쓸 수 없어요. 새로 만들까요?", "새로 만들기")) return;
                await repo.regenerateInviteCode(group.id);
                await refresh("새 초대 코드를 만들었어요.");
            } else if (action === "dday-delete") {
                await repo.deleteDday(button.dataset.id);
                await refresh("디데이를 삭제했어요.");
            } else if (action === "move") {
                const order = members.map(m => m.user_id);
                const i = Number(button.dataset.index);
                const j = i + Number(button.dataset.step);
                [order[i], order[j]] = [order[j], order[i]];
                await repo.reorderMembers(group.id, order);
                await refresh();
            } else if (action === "promote") {
                await repo.setMemberRole(group.id, user, "admin");
                await refresh(`${nameOf(user)} 님을 방장으로 지정했어요.`);
            } else if (action === "demote") {
                await repo.setMemberRole(group.id, user, "member");
                await refresh(`${nameOf(user)} 님의 방장을 해제했어요.`);
            } else if (action === "transfer") {
                if (!await confirmModal("방장 넘기기", `${nameOf(user)} 님이 방장이 되고, 나는 일반 멤버가 돼요.`, "넘기기")) return;
                await repo.transferAdmin(group.id, user);
                await refresh(`${nameOf(user)} 님에게 방장을 넘겼어요.`);
            } else if (action === "remove") {
                if (!await confirmModal("멤버 내보내기", `${nameOf(user)} 님을 그룹에서 내보낼까요? 지금까지의 기록은 그룹에 남아요.`, "내보내기")) return;
                await repo.removeMember(group.id, user);
                await refresh(`${nameOf(user)} 님을 내보냈어요.`);
            } else if (action === "leave") {
                const alone = members.length === 1;
                const message = alone ? "혼자 남은 그룹이라 나가면 그룹이 삭제돼요." : "그룹에서 나갈까요? 다시 들어오려면 초대 코드가 필요해요.";
                if (!await confirmModal("그룹 나가기", message, "나가기")) return;
                await repo.leaveGroup(group.id);
                navigate("#/groups", alone ? "그룹을 삭제했어요." : "그룹에서 나왔어요.");
            }
        } catch (error) {
            showToast(errorMessage(error));
        }
    };
}
