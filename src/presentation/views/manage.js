import { errorMessage } from "../../application/errors.js";
import { parseSettingsForm } from "../../application/settings-form.js";
import { formatTimeTyping, normalizeTimeText } from "../../domain/time-input.js";
import * as repo from "../../infrastructure/groups-repo.js";
import { escapeHtml, handleSubmit, render } from "../dom.js";
import { confirmModal } from "../modals.js";
import { showToast } from "../toast.js";
import { bindInvitePanel, invitePanel } from "./groups.js";

const hoursValue = v => String(Number(v));

function settingsSection(group) {
    return `
        <section class="manage-section">
            <form class="auth-form" data-form="settings" novalidate>
                <label class="auth-field"><span>Group name</span><input name="name" maxlength="40" required value="${escapeHtml(group.name)}"></label>
                <div class="field-row">
                    <label class="auth-field"><span>Min. study hours</span><input name="min_study_hours" inputmode="decimal" value="${hoursValue(group.min_study_hours)}"></label>
                    <label class="auth-field"><span>Start time (all members)</span><input name="default_start_time" inputmode="numeric" maxlength="5" value="${escapeHtml(String(group.default_start_time).slice(0, 5))}"></label>
                </div>
                <label class="check-field"><input type="checkbox" name="bonus_enabled" ${group.bonus_enabled ? "checked" : ""}> Use bonus</label>
                <div class="field-row">
                    <label class="auth-field"><span>Bonus at (hours or more)</span><input name="bonus_hours" inputmode="decimal" value="${hoursValue(group.bonus_hours)}"></label>
                    <label class="auth-field"><span>Fine per point</span><div class="money-input"><em aria-hidden="true">₩</em><input name="fine_unit" inputmode="numeric" value="${group.fine_unit}"></div></label>
                </div>
                <fieldset class="choice-field">
                    <legend>Who can check</legend>
                    <label><input type="radio" name="edit_mode" value="self" ${group.edit_mode === "self" ? "checked" : ""}> Everyone – each member checks their own (admins can check all)</label>
                    <label><input type="radio" name="edit_mode" value="admin_only" ${group.edit_mode === "admin_only" ? "checked" : ""}> Admins only – only admins can check</label>
                </fieldset>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button is-primary">Save</button>
            </form>
        </section>`;
}

function rulesReadonly(group) {
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">Rules</h3>
            <dl class="account-info">
                <dt>Min. study hours</dt><dd>${hoursValue(group.min_study_hours)}h</dd>
                <dt>Bonus</dt><dd>${group.bonus_enabled ? `${hoursValue(group.bonus_hours)}h or more` : "Off"}</dd>
                <dt>Fine per point</dt><dd>₩${Number(group.fine_unit).toLocaleString()}</dd>
                <dt>Start time</dt><dd>${escapeHtml(String(group.default_start_time).slice(0, 5))}</dd>
                <dt>Who can check</dt><dd>${group.edit_mode === "self" ? "Everyone (own records)" : "Admins only"}</dd>
            </dl>
            <p class="auth-note">Only admins can change the rules.</p>
        </section>`;
}

function ddaySection(group) {
    const ddays = [...(group.group_ddays ?? [])].sort((a, b) => a.target_date.localeCompare(b.target_date));
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">D-days (${ddays.length}/3)</h3>
            ${ddays.length ? `<ul class="member-list">${ddays.map(d => `
                <li><span>${escapeHtml(d.label)} <span class="auth-note">${escapeHtml(d.target_date)}</span></span>
                    <button type="button" class="text-button is-danger" data-action="dday-delete" data-id="${d.id}">Delete</button></li>`).join("")}</ul>`
                : `<p class="auth-note">No D-days yet.</p>`}
            ${ddays.length < 3 ? `
            <form class="auth-form" data-form="dday" novalidate>
                <div class="field-row">
                    <label class="auth-field"><span>Name</span><input name="label" maxlength="20" required placeholder="e.g. Exam"></label>
                    <label class="auth-field"><span>Date</span><input name="date" type="date" required></label>
                </div>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">Add D-day</button>
            </form>` : ""}
        </section>`;
}

function memberSection(members, me, isAdmin) {
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">Members (${members.length})</h3>
            <ul class="member-list">${members.map((m, i) => `
                <li class="member-item">
                    <span class="member-name">${escapeHtml(m.nickname)}${m.user_id === me.userId ? ` <span class="auth-note">(me)</span>` : ""}
                        ${m.role === "admin" ? `<span class="role-badge" role="img" aria-label="Admin" title="Admin"><i class="fa-solid fa-crown" aria-hidden="true"></i></span>` : ""}</span>
                    ${isAdmin ? `
                    <span class="member-actions">
                        <button type="button" class="text-button" data-action="move" data-index="${i}" data-step="-1" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
                        <button type="button" class="text-button" data-action="move" data-index="${i}" data-step="1" ${i === members.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
                        ${m.user_id !== me.userId ? `
                            ${m.role === "admin"
                                ? `<button type="button" class="text-button" data-action="demote" data-user="${m.user_id}">Remove admin</button>`
                                : `<button type="button" class="text-button" data-action="promote" data-user="${m.user_id}">Make admin</button>
                                   <button type="button" class="text-button" data-action="transfer" data-user="${m.user_id}">Transfer admin</button>`}
                            <button type="button" class="text-button is-danger" data-action="remove" data-user="${m.user_id}">Remove</button>` : ""}
                    </span>` : ""}
                </li>`).join("")}
            </ul>
            ${isAdmin ? `<p class="auth-note">Use ↑↓ to reorder cards in the ledger. A group can have several admins.</p>` : ""}
        </section>`;
}

function mySection(meMember) {
    return `
        <section class="manage-section">
            <h3 class="auth-subtitle">Me</h3>
            <form class="auth-form" data-form="nickname" novalidate>
                <label class="auth-field"><span>Nickname</span><input name="nickname" maxlength="20" required value="${escapeHtml(meMember?.nickname ?? "")}"></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">Save nickname</button>
            </form>
            <button type="button" class="auth-button is-danger" data-action="leave">Leave group</button>
        </section>`;
}

export function manageTab(body, { group, members, me, refresh, navigate }) {
    const isAdmin = me.role === "admin";
    const meMember = members.find(m => m.user_id === me.userId);
    // 친구 초대는 맨 아래에 둔다
    const $ = render(body, `
        ${isAdmin ? settingsSection(group) : rulesReadonly(group)}
        ${isAdmin ? ddaySection(group) : ""}
        ${memberSection(members, me, isAdmin)}
        ${mySection(meMember)}
        <section class="manage-section" id="invite">
            <h3 class="auth-subtitle">Invite friends</h3>
            ${invitePanel(group.invite_code)}
            ${isAdmin ? `<button type="button" class="text-button" data-action="regenerate">New invite code</button>` : ""}
        </section>`);
    bindInvitePanel($, group.invite_code);

    const settingsForm = $("[data-form=settings]");
    if (settingsForm) {
        // 930 → 09:30 처럼 입력하는 대로 정리한다
        const timeInput = settingsForm.querySelector("[name=default_start_time]");
        timeInput.addEventListener("input", () => { timeInput.value = formatTimeTyping(timeInput.value); });
        timeInput.addEventListener("blur", () => { timeInput.value = normalizeTimeText(timeInput.value); });
        handleSubmit(settingsForm, {
            errorBox: settingsForm.querySelector(".auth-error"),
            toMessage: errorMessage,
            onSubmit: async data => {
                await repo.updateGroup(group.id, parseSettingsForm(data));
                await refresh("Settings saved.");
            },
        });
    }

    const ddayForm = $("[data-form=dday]");
    if (ddayForm) {
        handleSubmit(ddayForm, {
            errorBox: ddayForm.querySelector(".auth-error"),
            toMessage: errorMessage,
            onSubmit: async data => {
                const label = String(data.get("label")).trim();
                const date = data.get("date");
                if (!label || !date) throw { userMessage: "Enter a name and a date." };
                await repo.addDday(group.id, label, date);
                await refresh("D-day added.");
            },
        });
    }

    const nicknameForm = $("[data-form=nickname]");
    handleSubmit(nicknameForm, {
        errorBox: nicknameForm.querySelector(".auth-error"),
        toMessage: errorMessage,
        onSubmit: async data => {
            const nickname = String(data.get("nickname")).trim();
            if (!nickname) throw { message: "invalid_nickname" };
            await repo.updateNickname(group.id, me.userId, nickname);
            await refresh("Nickname changed.");
        },
    });

    const nameOf = userId => members.find(m => m.user_id === userId)?.nickname ?? "";

    body.onclick = async event => {
        const button = event.target.closest("button[data-action]");
        if (!button || button.disabled) return;
        const { action, user } = button.dataset;
        try {
            if (action === "regenerate") {
                if (!await confirmModal("New invite code", "Invite links you've already sent will stop working. Make a new code?", "Make new code")) return;
                await repo.regenerateInviteCode(group.id);
                await refresh("New invite code made.");
            } else if (action === "dday-delete") {
                await repo.deleteDday(button.dataset.id);
                await refresh("D-day deleted.");
            } else if (action === "move") {
                const order = members.map(m => m.user_id);
                const i = Number(button.dataset.index);
                const j = i + Number(button.dataset.step);
                [order[i], order[j]] = [order[j], order[i]];
                await repo.reorderMembers(group.id, order);
                await refresh();
            } else if (action === "promote") {
                await repo.setMemberRole(group.id, user, "admin");
                await refresh(`${nameOf(user)} is now an admin.`);
            } else if (action === "demote") {
                await repo.setMemberRole(group.id, user, "member");
                await refresh(`${nameOf(user)} is no longer an admin.`);
            } else if (action === "transfer") {
                if (!await confirmModal("Transfer admin", `${nameOf(user)} becomes an admin and you become a regular member.`, "Transfer")) return;
                await repo.transferAdmin(group.id, user);
                await refresh(`Admin transferred to ${nameOf(user)}.`);
            } else if (action === "remove") {
                if (!await confirmModal("Remove member", `Remove ${nameOf(user)} from the group? Their past records stay in the group.`, "Remove")) return;
                await repo.removeMember(group.id, user);
                await refresh(`${nameOf(user)} was removed.`);
            } else if (action === "leave") {
                const alone = members.length === 1;
                const message = alone ? "You're the only member, so leaving deletes the group." : "Leave the group? You'll need an invite link to come back.";
                if (!await confirmModal("Leave group", message, "Leave")) return;
                await repo.leaveGroup(group.id);
                navigate("#/groups", alone ? "Group deleted." : "You left the group.");
            }
        } catch (error) {
            showToast(errorMessage(error));
        }
    };
}
