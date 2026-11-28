import * as auth from "../../application/auth.js";
import { errorMessage } from "../../application/errors.js";
import { escapeHtml, handleSubmit, render, showSuccess } from "../dom.js";
import * as groupsRepo from "../../infrastructure/groups-repo.js";
import { confirmModal } from "../modals.js";

export function accountView(container, { session, flash }) {
    const user = session.user;
    const canChangePassword = auth.hasPasswordLogin(user);
    const $ = render(container, `
        <section class="auth-panel">
            <h2 class="auth-title">계정 관리</h2>
            ${flash ? `<p class="auth-flash" role="status">${escapeHtml(flash)}</p>` : ""}
            <dl class="account-info">
                <dt>이메일</dt><dd>${escapeHtml(user.email)}</dd>
                <dt>로그인 방법</dt><dd>${(user.identities ?? []).map(i => i.provider === "google" ? "구글" : "이메일").join(", ")}</dd>
            </dl>
            <form class="auth-form" data-nickname hidden novalidate>
                <h3 class="auth-subtitle">닉네임</h3>
                <label class="auth-field"><span>그룹에서 보이는 이름</span><input name="nickname" maxlength="20" required></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">닉네임 저장</button>
            </form>
            ${canChangePassword ? `
            <form class="auth-form" data-password novalidate>
                <h3 class="auth-subtitle">비밀번호 변경</h3>
                <label class="auth-field"><span>새 비밀번호 (6자 이상)</span><input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
                <label class="auth-field"><span>새 비밀번호 확인</span><input name="confirm" type="password" autocomplete="new-password" minlength="6" required></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">비밀번호 바꾸기</button>
            </form>` : ""}
            <button type="button" class="auth-button" data-logout>로그아웃</button>
            <nav class="auth-links"><a href="#/groups">홈으로</a></nav>
            <div class="danger-zone">
                <p class="auth-error" data-delete-error role="alert"></p>
                <button type="button" class="text-button is-danger" data-delete>회원 탈퇴</button>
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
                showSuccess(form.querySelector(".auth-error"), "닉네임을 바꿨어요.");
            },
        });
    }).catch(() => { /* 그룹을 못 불러오면 닉네임 칸만 숨긴 채로 둔다 */ });

    if (canChangePassword) {
        // 폼이 여러 개라 이름으로 집어서 연결한다 (첫 번째 폼에 붙으면 닉네임 저장이 비밀번호 변경을 부른다)
        const form = $("[data-password]");
        const box = form.querySelector(".auth-error");
        handleSubmit(form, {
            errorBox: box,
            toMessage: errorMessage,
            onSubmit: async data => {
                if (data.get("password") !== data.get("confirm")) throw { userMessage: "비밀번호 확인이 일치하지 않아요." };
                await auth.updatePassword(data.get("password"));
                form.reset();
                showSuccess(box, "비밀번호를 바꿨어요.");
            },
        });
    }
    $("[data-logout]").addEventListener("click", () => auth.signOut());
    $("[data-delete]").addEventListener("click", async () => {
        const ok = await confirmModal("회원 탈퇴",
            "계정과 내 기록이 모두 지워지고 되돌릴 수 없어요. 혼자 있는 그룹도 함께 삭제돼요. 내가 유일한 방장인 그룹이 있으면 먼저 다른 멤버를 방장으로 지정해 주세요.",
            "탈퇴하기");
        if (!ok) return;
        try {
            await auth.deleteAccount();
        } catch (error) {
            $("[data-delete-error]").textContent = errorMessage(error);
        }
    });
}
