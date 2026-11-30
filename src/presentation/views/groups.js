import { savedGroupOrder } from "../../application/auth.js";
import { errorMessage } from "../../application/errors.js";
import { defaultNickname, orderGroups, parseInviteCode } from "../../application/groups.js";
import * as repo from "../../infrastructure/groups-repo.js";
import { escapeHtml, handleSubmit, render } from "../dom.js";
import { showToast } from "../toast.js";

const nicknameField = value => `
    <label class="auth-field">
        <span>이 그룹에서 쓸 닉네임</span>
        <input name="nickname" maxlength="20" required value="${escapeHtml(value)}">
    </label>`;

// 한 사람은 그룹 하나에만: 이미 있으면 내 그룹으로 보내고 true
async function goToMyGroup(session) {
    const mine = await repo.listMyGroups(session.user.id);
    if (!mine.length) return false;
    window.location.replace(`#/g/${mine[0].id}/week`);
    return true;
}

const backLink = `<nav class="auth-links start-back"><a href="#/groups">← 처음으로</a></nav>`;

/** 예전 그룹 추가 화면 주소: 이제 홈에서 만들기·참여를 고른다 */
export function addGroupView() {
    window.location.replace("#/groups");
}

/** 그룹 만들기 화면 */
export async function createGroupView(container, { session, navigate }) {
    if (await goToMyGroup(session)) return;
    const $ = render(container, `
        <section class="page-panel start-form">
            <h2 class="auth-title">그룹 만들기</h2>
            <p class="auth-lead">그룹을 만든 사람이 방장이 돼요. 만든 뒤 초대 코드를 친구에게 알려 주세요.</p>
            <form class="auth-form group-form" data-create novalidate>
                <label class="auth-field"><span>그룹 이름</span><input name="name" maxlength="40" required placeholder="예) 수능 스터디"></label>
                ${nicknameField(defaultNickname(session.user))}
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button is-primary">만들기</button>
            </form>
            ${backLink}
        </section>`);
    $("input[name=name]").focus();

    handleSubmit($("[data-create]"), {
        errorBox: $("[data-create] .auth-error"),
        toMessage: errorMessage,
        onSubmit: async data => {
            const name = data.get("name").trim();
            if (!name) throw { userMessage: "그룹 이름을 입력해 주세요." };
            const groupId = await repo.createGroup(name, data.get("nickname"));
            navigate(`#/g/${groupId}/manage`, "그룹을 만들었어요! 맨 아래 친구 초대의 코드를 친구에게 알려 주세요.");
        },
    });
}

/** 초대 코드로 참여 화면: 코드를 확인하면 가입 화면(#/join/코드)으로 */
export async function enterCodeView(container, { session, navigate }) {
    if (await goToMyGroup(session)) return;
    const $ = render(container, `
        <section class="page-panel start-form">
            <h2 class="auth-title">그룹 참여하기</h2>
            <p class="auth-lead">친구에게 받은 초대 코드를 입력해 주세요.</p>
            <form class="auth-form group-form" data-join novalidate>
                <label class="auth-field"><span>초대 코드</span><input name="code" autocomplete="off" autocapitalize="characters" required placeholder="예) AB23CD45"></label>
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button is-primary">다음</button>
            </form>
            ${backLink}
        </section>`);
    $("input[name=code]").focus();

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

/** 홈: 그룹이 있으면 맨 앞 그룹으로 바로, 없으면 시작하기(만들기·참여하기 카드) */
export async function groupsView(container, { session, flash, navigate }) {
    const $ = render(container, `<p class="auth-note">불러오는 중...</p>`);
    try {
        const groups = orderGroups(await repo.listMyGroups(session.user.id), savedGroupOrder(session.user));
        if (groups.length) {
            if (flash) showToast(flash); // 그룹에서 나온 뒤 등 안내 문구는 알림으로
            window.location.replace(`#/g/${groups[0].id}/week`);
            return;
        }
        render(container, `
            <section class="home-empty">
                ${flash ? `<p class="auth-flash" role="status">${escapeHtml(flash)}</p>` : ""}
                <h2 class="start-title">어떻게 시작할까요?</h2>
                <p class="start-lead">스터디 그룹을 새로 만들거나, 친구의 그룹에 참여해 보세요.</p>
                <div class="start-options">
                    <a class="start-card" href="#/create">
                        <span class="start-card-title">그룹 만들기</span>
                        <span class="start-card-desc">새 스터디를 열고 친구를 초대해요</span>
                        <i class="fa-solid fa-arrow-right start-card-arrow" aria-hidden="true"></i>
                    </a>
                    <a class="start-card" href="#/enter">
                        <span class="start-card-title">그룹 참여하기</span>
                        <span class="start-card-desc">친구에게 받은 초대 코드로 들어가요</span>
                        <i class="fa-solid fa-arrow-right start-card-arrow" aria-hidden="true"></i>
                    </a>
                </div>
            </section>`);
    } catch (error) {
        $("p").textContent = errorMessage(error);
    }
}

// 초대받은 그룹: 이름을 크게, 아래에 멤버 수
function inviteCard(preview) {
    const limit = Number.isInteger(preview.max_members) ? ` / ${preview.max_members}` : "";
    return `
        <div class="invite-card">
            <span class="invite-card-label">초대받은 그룹</span>
            <strong class="invite-card-name">${escapeHtml(preview.group_name)}</strong>
            <span class="invite-card-meta">멤버 ${preview.member_count}${limit}명</span>
        </div>`;
}

export async function joinView(container, { session, params, navigate }) {
    const code = parseInviteCode(params.code);
    const $ = render(container, `
        <section class="page-panel start-form">
            <h2 class="auth-title">그룹 참여하기</h2>
            <div data-body class="join-body"><p class="auth-note">초대 정보를 확인하는 중...</p></div>
        </section>`);
    const body = $("[data-body]");

    const invalid = () => {
        body.innerHTML = `
            <p class="auth-lead">${escapeHtml(errorMessage({ message: "invalid_invite_code" }))}</p>
            <nav class="auth-links"><a href="#/groups">홈으로</a></nav>`;
    };
    if (!code) return invalid();

    try {
        const preview = await repo.previewInvite(code);
        if (!preview) return invalid();
        if (await repo.getGroup(preview.group_id)) {
            navigate(`#/g/${preview.group_id}`, "이미 참여한 그룹이에요.");
            return;
        }
        // 한 사람은 그룹 하나에만 들어갈 수 있다
        const mine = await repo.listMyGroups(session.user.id);
        if (mine.length) {
            body.innerHTML = `
                ${inviteCard(preview)}
                <p class="auth-note join-note">이미 <strong>${escapeHtml(mine[0].name)}</strong> 그룹에 들어가 있어요. 그룹은 하나만 참여할 수 있어요.</p>
                <nav class="auth-links"><a href="#/groups">내 그룹으로</a></nav>`;
            return;
        }
        // 인원이 다 찼으면 가입 칸 대신 안내
        if (Number.isInteger(preview.max_members) && preview.member_count >= preview.max_members) {
            body.innerHTML = `
                ${inviteCard(preview)}
                <p class="auth-note join-note">그룹 인원이 다 찼어요 (${preview.member_count}/${preview.max_members}명). 방장에게 인원을 늘려 달라고 해 주세요.</p>
                <nav class="auth-links"><a href="#/groups">홈으로</a></nav>`;
            return;
        }
        body.innerHTML = `
            ${inviteCard(preview)}
            <form class="auth-form" novalidate>
                ${nicknameField(defaultNickname(session.user))}
                <p class="auth-error" role="alert"></p>
                <button type="submit" class="auth-button is-primary">참여하기</button>
            </form>
            <nav class="auth-links start-back"><a href="#/groups">← 나중에 할게요</a></nav>`;
        handleSubmit(body.querySelector("form"), {
            errorBox: body.querySelector(".auth-error"),
            toMessage: errorMessage,
            onSubmit: async data => {
                const groupId = await repo.joinGroup(code, data.get("nickname"));
                navigate(`#/g/${groupId}`);
            },
        });
    } catch (error) {
        body.innerHTML = `<p class="auth-error">${escapeHtml(errorMessage(error))}</p>`;
    }
}

export function notFoundView(container) {
    render(container, `
        <section class="auth-panel">
            <h2 class="auth-title">페이지를 찾을 수 없어요</h2>
            <nav class="auth-links"><a href="#/">처음으로</a></nav>
        </section>`);
}
