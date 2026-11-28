import "./styles.css";
import { getSession, onAuthChange } from "./application/auth.js";
import { parseRoute, resolveNavigation } from "./application/navigation.js";
import { returnTo } from "./application/return-to.js";
import { supabase } from "./infrastructure/supabase-client.js";
import { escapeHtml } from "./presentation/dom.js";
import { accountView } from "./presentation/views/account.js";
import { forgotView, landingView, loginView, resetView, signupView } from "./presentation/views/auth.js";
import { groupView } from "./presentation/views/group.js";
import { addGroupView, groupsView, joinView, notFoundView } from "./presentation/views/groups.js";

const container = document.getElementById("app");
const accountLink = document.getElementById("account-link");

let session = null;
let flash = "";

// 실제 서비스는 구글 로그인만 쓴다. 이메일 가입·비밀번호 화면은 로컬 테스트 서버에서만 연다.
const emailAuth = import.meta.env.DEV;

const views = {
    home: landingView,
    login: loginView,
    signup: emailAuth ? signupView : loginView,
    forgot: emailAuth ? forgotView : loginView,
    reset: emailAuth ? resetView : loginView,
    groups: groupsView,
    add: addGroupView,
    account: accountView,
    join: joinView,
    group: groupView,
    notFound: notFoundView,
};

function navigate(hash, message = "") {
    flash = message;
    if (window.location.hash === hash) route();
    else window.location.hash = hash;
}

function route() {
    const hash = window.location.hash || "#/";
    const current = parseRoute(hash);
    const decision = resolveNavigation(current, hash, { hasSession: Boolean(session), returnTo: returnTo.get() });

    if (decision.saveReturnTo) returnTo.save(decision.saveReturnTo);
    if (decision.clearReturnTo) returnTo.clear();
    if (decision.redirect) {
        window.location.replace(decision.redirect);
        return;
    }

    accountLink.classList.toggle("hidden", !session);
    // 머리글의 D-day·규칙 줄은 그룹 화면에서만 채운다
    document.getElementById("header-metrics").innerHTML = "";
    const rulebar = document.getElementById("header-rulebar");
    rulebar.innerHTML = "";
    rulebar.hidden = true;
    // 로그인 전 첫 화면은 위쪽 머리글 없이 흰 바탕에 로고만
    document.body.classList.toggle("is-landing", current.name === "home");
    const message = flash;
    flash = "";
    views[current.name](container, { session, params: current.params, flash: message, navigate });
    window.scrollTo(0, 0);
}

// 메일 링크·구글 로그인에서 돌아온 경우 주소의 ?code=, ?error= 를 정리하고 안내 문구를 정한다
function consumeRedirectParams(hadSession) {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("code") && !params.has("error") && !params.has("error_description")) return;

    if (params.has("error_description") || params.has("error")) {
        const description = params.get("error_description") || "";
        flash = /expired|invalid/i.test(description)
            ? "This link has expired or was already used. Please request a new one."
            : "Something went wrong while signing in. Please try again.";
    } else if (!hadSession) {
        // 다른 브라우저에서 메일 링크를 연 경우: 링크를 요청한 브라우저가 아니라 세션을 만들 수 없다
        flash = window.location.hash.startsWith("#/reset")
            ? "Open the reset link in the browser where you requested it, or request a new one here."
            : "Your email is verified. Please sign in.";
    }
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
}

async function boot() {
    if (!supabase) {
        container.innerHTML = `<p class="auth-lead">Server settings are missing. Please tell the admin.</p>`;
        return;
    }
    try {
        session = await getSession();
    } catch (error) {
        console.error(error);
    }
    consumeRedirectParams(Boolean(session));

    onAuthChange((event, nextSession) => {
        const changed = Boolean(session) !== Boolean(nextSession);
        session = nextSession;
        if (event === "PASSWORD_RECOVERY") {
            setTimeout(() => navigate("#/reset"), 0);
        } else if (changed) {
            // 콜백 안에서 Supabase를 다시 부르면 교착이 생길 수 있어 다음 틱으로 미룬다
            setTimeout(() => navigate(nextSession ? (window.location.hash || "#/") : "#/",
                nextSession ? "" : "Signed out."), 0);
        }
    });

    window.addEventListener("hashchange", route);
    route();
}

boot().catch(error => {
    container.innerHTML = `<p class="auth-lead">Something went wrong: ${escapeHtml(error.message)}</p>`;
});
