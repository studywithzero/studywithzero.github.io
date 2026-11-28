import * as auth from "../../application/auth.js";
import { errorMessage } from "../../application/errors.js";
import { createNonce } from "../../domain/nonce.js";
import { loadGoogleIdentity } from "../../infrastructure/google-identity.js";
import { detectInAppBrowser, externalOpenUrl } from "../../application/in-app-browser.js";
import { returnTo } from "../../application/return-to.js";
import { copyText } from "../clipboard.js";
import { escapeHtml, handleSubmit, render } from "../dom.js";

const GOOGLE_ICON = `<svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>`;

function shell(title, body, { lead = "", flash = "" } = {}) {
    return `
        <section class="auth-panel">
            <h2 class="auth-title">${title}</h2>
            ${lead ? `<p class="auth-lead">${lead}</p>` : ""}
            ${flash ? `<p class="auth-flash" role="status">${escapeHtml(flash)}</p>` : ""}
            ${body}
        </section>`;
}

const emailField = (value = "") => `
    <label class="auth-field">
        <span>Email</span>
        <input name="email" type="email" autocomplete="email" required value="${escapeHtml(value)}">
    </label>`;

const passwordField = (name, label, autocomplete) => `
    <label class="auth-field">
        <span>${label}</span>
        <input name="${name}" type="password" autocomplete="${autocomplete}" minlength="6" required>
    </label>`;

function bindGoogle($) {
    $("[data-google]").addEventListener("click", async () => {
        $(".auth-error").textContent = "";
        try {
            await auth.signInWithGoogle();
        } catch (error) {
            $(".auth-error").textContent = errorMessage(error);
        }
    });
}

// 구글 공식 버튼으로 바꾼다. 구글 동의 화면에 Supabase 주소 대신 우리 사이트 주소가 보인다.
// 클라이언트 ID가 없거나(로컬 개발) 스크립트를 못 불러오면 기존 버튼(리디렉션 방식)을 그대로 둔다.
async function mountGoogleButton($) {
    const clientId = auth.googleClientId();
    const slot = $("[data-google-slot]");
    if (!clientId || !slot) return;
    const [api, nonce] = await Promise.all([loadGoogleIdentity(), createNonce()]);
    if (!api || !slot.isConnected) return;

    api.initialize({
        client_id: clientId,
        nonce: nonce.hashed,
        context: "signin",
        ux_mode: "popup",
        itp_support: true,
        use_fedcm_for_button: true,
        callback: async ({ credential }) => {
            $(".auth-error").textContent = "";
            try {
                await auth.signInWithGoogleIdToken(credential, nonce.raw);
            } catch (error) {
                $(".auth-error").textContent = errorMessage(error);
            }
        },
    });
    const host = document.createElement("div");
    host.className = "google-button-host";
    slot.replaceChildren(host);
    api.renderButton(host, {
        type: "standard", theme: "outline", size: "large", shape: "pill",
        text: "continue_with", logo_alignment: "center", locale: "ko",
        width: Math.min(400, Math.max(240, slot.clientWidth)),
    });
}

function inAppNotice(inApp) {
    const target = auth.appUrl(returnTo.get() ?? "#/groups");
    const external = externalOpenUrl(inApp, target);
    return `
        <div class="inapp-notice">
            <p><strong>Google sign-in doesn't work inside this app's browser.</strong></p>
            ${external
                ? `<p>Tap the button below to open it in ${inApp.os === "ios" ? "Safari" : "Chrome"} or your default browser.</p>
                   <a class="auth-button is-primary" href="${escapeHtml(external)}">Open in browser</a>`
                : `<p>Use the <strong>⋯ menu</strong> and choose <strong>"Open in Safari"</strong> (or "Open in browser").</p>
                   <button type="button" class="auth-button" data-copy-link>Copy link to open it yourself</button>
                   <p class="auth-note" data-copy-result></p>`}
        </div>`;
}

// 로컬 테스트 서버(npm run dev)에서만 보이는 이메일 로그인 – 실제 서비스는 구글 로그인만 쓴다
const devEmailLogin = `
    <details class="dev-login">
        <summary>Dev email sign-in (local only)</summary>
        <form class="auth-form" novalidate>
            ${emailField()}
            ${passwordField("password", "Password", "current-password")}
            <p class="auth-error" data-dev-error role="alert"></p>
            <button type="submit" class="auth-button">Sign in with email</button>
        </form>
        <nav class="auth-links"><a href="#/signup">Sign up with email</a><a href="#/forgot">Forgot password</a></nav>
    </details>`;

// 로그인 전 첫 화면: 흰 바탕 가운데 로고, 아래에 로그인으로 가는 링크
export function landingView(container) {
    render(container, `
        <section class="landing">
            <!-- 로고가 정해지면 이 자리를 바꾼다 -->
            <h1 class="landing-logo">STUDY MATE</h1>
            <a class="landing-start" href="#/login">→ Sign in to start</a>
        </section>`);
}

export function loginView(container, { flash }) {
    const inApp = detectInAppBrowser(navigator.userAgent);
    const $ = render(container, shell("Sign in", `
        ${inApp ? inAppNotice(inApp) : `
        <div data-google-slot>
            <button type="button" class="auth-button is-google" data-google>${GOOGLE_ICON}<span>Continue with Google</span></button>
        </div>
        <p class="auth-error" role="alert"></p>
        <p class="auth-note">New here? You'll be signed up automatically, and your Google name becomes your nickname.</p>`}
        ${import.meta.env.DEV ? devEmailLogin : ""}`,
    { flash }));

    if (!inApp) {
        bindGoogle($);
        mountGoogleButton($).catch(error => console.error(error));
    }

    $("[data-copy-link]")?.addEventListener("click", async () => {
        const ok = await copyText(auth.appUrl(returnTo.get() ?? "#/groups"));
        $("[data-copy-result]").textContent = ok ? "Copied. Paste it into Safari or Chrome." : "Couldn't copy the link.";
    });

    const devForm = $(".dev-login form");
    if (devForm) {
        handleSubmit(devForm, {
            errorBox: $("[data-dev-error]"),
            toMessage: errorMessage,
            onSubmit: async form => {
                await auth.signIn(form.get("email").trim(), form.get("password"));
            },
        });
    }
}

export function signupView(container) {
    const $ = render(container, shell("Sign up", `
        <form class="auth-form" novalidate>
            ${emailField()}
            ${passwordField("password", "Password (6+ characters)", "new-password")}
            ${passwordField("confirm", "Confirm password", "new-password")}
            <p class="auth-error" role="alert"></p>
            <button type="submit" class="auth-button is-primary">Sign up</button>
        </form>
        <nav class="auth-links">
            <a href="#/login">I already have an account</a>
        </nav>`, { lead: "Use an email you check. Verification and password reset emails go there." }));

    handleSubmit($("form"), {
        errorBox: $(".auth-error"),
        toMessage: errorMessage,
        onSubmit: async form => {
            const email = form.get("email").trim();
            const password = form.get("password");
            if (password !== form.get("confirm")) throw { userMessage: "Passwords don't match." };
            const result = await auth.signUp(email, password);
            // 이미 가입된 이메일이면 Supabase는 오류 대신 identities가 빈 사용자를 돌려준다
            if (result.user && result.user.identities?.length === 0) {
                throw { message: "User already registered" };
            }
            checkEmailView(container, { email, kind: "signup" });
        },
    });
}

export function checkEmailView(container, { email, kind }) {
    const lead = kind === "signup"
        ? `We sent a verification email to <strong>${escapeHtml(email)}</strong>.<br>Open the link in it to finish signing up.`
        : `We sent a password reset email to <strong>${escapeHtml(email)}</strong>.<br>Open the link in it to set a new password.`;
    const $ = render(container, shell("Check your email", `
        <p class="auth-note">Can't find it? Check your spam folder. Opening the link in this browser works best.</p>
        <p class="auth-error" role="alert"></p>
        ${kind === "signup" ? `<button type="button" class="auth-button" data-resend>Resend verification email</button>` : ""}
        <nav class="auth-links"><a href="#/login">Back to sign in</a></nav>`, { lead }));

    $("[data-resend]")?.addEventListener("click", async event => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
            await auth.resendSignupEmail(email);
            $(".auth-error").textContent = "Sent again.";
        } catch (error) {
            $(".auth-error").textContent = errorMessage(error);
        } finally {
            button.disabled = false;
        }
    });
}

export function forgotView(container, { flash }) {
    const $ = render(container, shell("Forgot password", `
        <form class="auth-form" novalidate>
            ${emailField()}
            <p class="auth-error" role="alert"></p>
            <button type="submit" class="auth-button is-primary">Send reset email</button>
        </form>
        <nav class="auth-links"><a href="#/login">Back to sign in</a></nav>`,
    { lead: "Enter your email and we'll send you a link to set a new password.", flash }));

    handleSubmit($("form"), {
        errorBox: $(".auth-error"),
        toMessage: errorMessage,
        onSubmit: async form => {
            const email = form.get("email").trim();
            await auth.sendPasswordReset(email);
            checkEmailView(container, { email, kind: "reset" });
        },
    });
}

export function resetView(container, { navigate }) {
    const $ = render(container, shell("Set a new password", `
        <form class="auth-form" novalidate>
            ${passwordField("password", "New password (6+ characters)", "new-password")}
            ${passwordField("confirm", "Confirm new password", "new-password")}
            <p class="auth-error" role="alert"></p>
            <button type="submit" class="auth-button is-primary">Change password</button>
        </form>`));

    handleSubmit($("form"), {
        errorBox: $(".auth-error"),
        toMessage: errorMessage,
        onSubmit: async form => {
            const password = form.get("password");
            if (password !== form.get("confirm")) throw { userMessage: "Passwords don't match." };
            await auth.updatePassword(password);
            navigate("#/groups", "Password changed.");
        },
    });
}
