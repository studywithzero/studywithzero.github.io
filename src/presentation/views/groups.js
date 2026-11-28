import { appUrl, savedGroupOrder } from "../../application/auth.js";
import { errorMessage } from "../../application/errors.js";
import { defaultNickname, orderGroups, parseInviteCode } from "../../application/groups.js";
import * as repo from "../../infrastructure/groups-repo.js";
import { copyText } from "../clipboard.js";
import { escapeHtml, handleSubmit, render } from "../dom.js";
import { showToast } from "../toast.js";

const nicknameField = value => `
    <label class="auth-field">
        <span>Your nickname in this group</span>
        <input name="nickname" maxlength="20" required value="${escapeHtml(value)}">
    </label>`;

export const inviteLinkOf = code => appUrl(`#/join/${code}`);

export function invitePanel(code) {
    return `
        <div class="invite-box">
            <p class="invite-label">Invite link</p>
            <p class="invite-link" data-invite-link>${escapeHtml(inviteLinkOf(code))}</p>
            <p class="invite-code">Invite code <strong>${escapeHtml(code)}</strong></p>
            <button type="button" class="auth-button" data-copy-invite>Copy link</button>
            <p class="auth-note" data-copy-result></p>
        </div>`;
}

export function bindInvitePanel($, code) {
    $("[data-copy-invite]")?.addEventListener("click", async () => {
        const ok = await copyText(inviteLinkOf(code));
        $("[data-copy-result]").textContent = ok ? "Copied. Send it to your friends on KakaoTalk." : "Couldn't copy. Press and hold the link above to copy it.";
    });
}

/** 그룹 추가 화면: 새 그룹 만들기와 초대 코드로 참여를 한 화면에 */
export async function addGroupView(container, { session, navigate }) {
    // 한 사람은 그룹 하나에만: 이미 있으면 홈(내 그룹)으로
    const mine = await repo.listMyGroups(session.user.id);
    if (mine.length) {
        window.location.replace(`#/g/${mine[0].id}/week`);
        return;
    }
    const $ = render(container, `
        <section class="page-panel add-group">
            <h2 class="auth-title">Add a group</h2>
            <form class="auth-form group-form" data-create novalidate>
                <h3 class="auth-subtitle">Create a new group</h3>
                <label class="auth-field"><span>Group name</span><input name="name" maxlength="40" required placeholder="e.g. Morning study"></label>
                ${nicknameField(defaultNickname(session.user))}
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button is-primary">Create</button>
            </form>
            <div class="add-group-or"><span>or</span></div>
            <form class="auth-form group-form" data-join novalidate>
                <h3 class="auth-subtitle">Join with an invite</h3>
                <label class="auth-field"><span>Invite code or link</span><input name="code" autocomplete="off" autocapitalize="characters" required placeholder="e.g. AB23CD45"></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button">Join</button>
            </form>
        </section>`);

    handleSubmit($("[data-create]"), {
        errorBox: $("[data-create] .auth-error"),
        toMessage: errorMessage,
        onSubmit: async data => {
            const name = data.get("name").trim();
            if (!name) throw { userMessage: "Enter a group name." };
            const groupId = await repo.createGroup(name, data.get("nickname"));
            navigate(`#/g/${groupId}/manage`, "Group created! Send the invite link at the bottom to your friends.");
        },
    });
    handleSubmit($("[data-join]"), {
        errorBox: $("[data-join] .auth-error"),
        toMessage: errorMessage,
        onSubmit: async data => {
            const code = parseInviteCode(data.get("code"));
            if (!code) throw { message: "invalid_invite_code" };
            navigate(`#/join/${code}`);
        },
    });
}

/** 홈: 그룹이 있으면 맨 앞 그룹으로 바로, 없으면 가운데 [그룹 추가] */
export async function groupsView(container, { session, flash, navigate }) {
    const $ = render(container, `<p class="auth-note">Loading...</p>`);
    try {
        const groups = orderGroups(await repo.listMyGroups(session.user.id), savedGroupOrder(session.user));
        if (groups.length) {
            if (flash) showToast(flash); // 그룹에서 나온 뒤 등 안내 문구는 알림으로
            window.location.replace(`#/g/${groups[0].id}/week`);
            return;
        }
        render(container, `
            <section class="home-empty">
                <h2 class="auth-title">My group</h2>
                ${flash ? `<p class="auth-flash" role="status">${escapeHtml(flash)}</p>` : ""}
                <p class="auth-note">You're not in a group yet.</p>
                <a class="auth-button is-primary home-add" href="#/add">Add a group</a>
            </section>`);
    } catch (error) {
        $("p").textContent = errorMessage(error);
    }
}

export async function joinView(container, { session, params, navigate }) {
    const code = parseInviteCode(params.code);
    const $ = render(container, `
        <section class="auth-panel">
            <h2 class="auth-title">Join group</h2>
            <div data-body><p class="auth-note">Checking the invite...</p></div>
        </section>`);
    const body = $("[data-body]");

    const invalid = () => {
        body.innerHTML = `
            <p class="auth-lead">${escapeHtml(errorMessage({ message: "invalid_invite_code" }))}</p>
            <nav class="auth-links"><a href="#/groups">Home</a></nav>`;
    };
    if (!code) return invalid();

    try {
        const preview = await repo.previewInvite(code);
        if (!preview) return invalid();
        if (await repo.getGroup(preview.group_id)) {
            navigate(`#/g/${preview.group_id}`, "You're already in this group.");
            return;
        }
        // 한 사람은 그룹 하나에만 들어갈 수 있다
        const mine = await repo.listMyGroups(session.user.id);
        if (mine.length) {
            body.innerHTML = `
                <p class="auth-lead">You're invited to <strong>${escapeHtml(preview.group_name)}</strong>.</p>
                <p class="auth-note">You're already in <strong>${escapeHtml(mine[0].name)}</strong>. You can only be in one group.</p>
                <nav class="auth-links"><a href="#/groups">Go to my group</a></nav>`;
            return;
        }
        body.innerHTML = `
            <p class="auth-lead">You're invited to <strong>${escapeHtml(preview.group_name)}</strong>.<br>${preview.member_count} member${preview.member_count === 1 ? "" : "s"} so far</p>
            <form class="auth-form" novalidate>
                ${nicknameField(defaultNickname(session.user))}
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button is-primary">Join</button>
            </form>
            <nav class="auth-links"><a href="#/groups">Maybe later</a></nav>`;
        handleSubmit(body.querySelector("form"), {
            errorBox: body.querySelector(".auth-error"),
            toMessage: errorMessage,
            onSubmit: async data => {
                const groupId = await repo.joinGroup(code, data.get("nickname"));
                navigate(`#/g/${groupId}`, `You joined ${preview.group_name}!`);
            },
        });
    } catch (error) {
        body.innerHTML = `<p class="auth-error">${escapeHtml(errorMessage(error))}</p>`;
    }
}

export function notFoundView(container) {
    render(container, `
        <section class="auth-panel">
            <h2 class="auth-title">Page not found</h2>
            <nav class="auth-links"><a href="#/">Go to start</a></nav>
        </section>`);
}
