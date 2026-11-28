import * as auth from "../../application/auth.js";
import { errorMessage } from "../../application/errors.js";
import { escapeHtml, handleSubmit, render } from "../dom.js";
import * as groupsRepo from "../../infrastructure/groups-repo.js";
import { confirmModal } from "../modals.js";

export function accountView(container, { session, flash }) {
    const user = session.user;
    const canChangePassword = auth.hasPasswordLogin(user);
    const $ = render(container, `
        <section class="auth-panel">
            <h2 class="auth-title">Account</h2>
            ${flash ? `<p class="auth-flash" role="status">${escapeHtml(flash)}</p>` : ""}
            <dl class="account-info">
                <dt>Email</dt><dd>${escapeHtml(user.email)}</dd>
                <dt>Sign-in</dt><dd>${(user.identities ?? []).map(i => i.provider === "google" ? "Google" : "Email").join(", ")}</dd>
            </dl>
            <form class="auth-form" data-nickname hidden novalidate>
                <h3 class="auth-subtitle">Nickname</h3>
                <label class="auth-field"><span>Shown to your group</span><input name="nickname" maxlength="20" required></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">Save nickname</button>
            </form>
            ${canChangePassword ? `
            <form class="auth-form" data-password novalidate>
                <h3 class="auth-subtitle">Change password</h3>
                <label class="auth-field"><span>New password (6+ characters)</span><input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
                <label class="auth-field"><span>Confirm new password</span><input name="confirm" type="password" autocomplete="new-password" minlength="6" required></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">Change password</button>
            </form>` : ""}
            <button type="button" class="auth-button" data-logout>Sign out</button>
            <nav class="auth-links"><a href="#/groups">Home</a></nav>
            <div class="danger-zone">
                <p class="auth-error" data-delete-error role="alert"></p>
                <button type="button" class="text-button is-danger" data-delete>Delete account</button>
            </div>
        </section>`);

    // 닉네임: 한 사람 한 그룹이라 내 그룹에서 쓰는 이름을 여기서 바꾼다
    groupsRepo.listMyGroups(user.id).then(([group]) => {
        if (!group) return;
        const form = $("[data-nickname]");
        form.elements.nickname.value = group.nickname;
        form.hidden = false;
        handleSubmit(form, {
            errorBox: form.querySelector(".auth-error"),
            toMessage: errorMessage,
            onSubmit: async data => {
                const nickname = data.get("nickname").trim();
                if (!nickname) throw { message: "invalid_nickname" };
                await groupsRepo.updateNickname(group.id, user.id, nickname);
                form.querySelector(".auth-error").textContent = "Nickname saved.";
            },
        });
    }).catch(() => { /* 그룹을 못 불러오면 닉네임 칸만 숨긴 채로 둔다 */ });

    if (canChangePassword) {
        const form = $("[data-password]");
        const box = form.querySelector(".auth-error");
        handleSubmit(form, {
            errorBox: box,
            toMessage: errorMessage,
            onSubmit: async data => {
                if (data.get("password") !== data.get("confirm")) throw { userMessage: "Passwords don't match." };
                await auth.updatePassword(data.get("password"));
                form.reset();
                box.textContent = "Password changed.";
            },
        });
    }
    $("[data-logout]").addEventListener("click", () => auth.signOut());
    $("[data-delete]").addEventListener("click", async () => {
        const ok = await confirmModal("Delete account",
            "Your account and records will be deleted for good. A group with only you in it is deleted too. If you're the only admin of a group, make another member an admin first.",
            "Delete");
        if (!ok) return;
        try {
            await auth.deleteAccount();
        } catch (error) {
            $("[data-delete-error]").textContent = errorMessage(error);
        }
    });
}
