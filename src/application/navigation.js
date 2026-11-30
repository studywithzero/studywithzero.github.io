// 해시 라우팅: GitHub Pages에는 SPA fallback이 없어서 #/ 경로를 쓴다.

const GROUP_TABS = ["week", "manage"];
const PUBLIC_ONLY = new Set(["login", "signup", "forgot"]);
const OPEN = new Set(["notFound"]);

export function parseRoute(hash) {
    const path = (hash || "").replace(/^#/, "").split("?")[0].replace(/\/+$/, "");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);

    if (parts.length === 0) return { name: "home", params: {} };
    const [head, ...rest] = parts;

    if (rest.length === 0 && ["login", "signup", "forgot", "reset", "groups", "account", "add", "create", "enter"].includes(head)) {
        return { name: head, params: {} };
    }
    if (head === "join" && rest.length === 1) {
        return { name: "join", params: { code: rest[0] } };
    }
    if (head === "g" && rest.length >= 1 && rest.length <= 2) {
        // 월간 탭은 없어졌다. 예전 월간 링크는 주간으로 연다
        const tab = rest[1] === "month" ? "week" : rest[1] ?? "week";
        if (GROUP_TABS.includes(tab)) return { name: "group", params: { id: rest[0], tab } };
    }
    return { name: "notFound", params: {} };
}

/**
 * 현재 화면을 보여줄지, 다른 곳으로 보낼지 정한다.
 * @returns {{redirect?: string, saveReturnTo?: string, clearReturnTo?: boolean}}
 */
export function resolveNavigation(route, hash, { hasSession, returnTo }) {
    if (hasSession && returnTo) {
        // 가입·구글 로그인·메일 인증 후에는 그룹 목록이나 첫 화면에 도착하므로 여기서 원래 주소로 보낸다
        if (returnTo === hash) return { clearReturnTo: true };
        if (route.name === "home" || route.name === "groups" || PUBLIC_ONLY.has(route.name)) {
            return { redirect: returnTo, clearReturnTo: true };
        }
    }
    if (route.name === "home") {
        // 로그인 전에는 로고와 'Sign in to start'만 있는 첫 화면을 보여 준다
        return hasSession ? { redirect: "#/groups" } : {};
    }
    if (PUBLIC_ONLY.has(route.name)) {
        return hasSession ? { redirect: "#/groups" } : {};
    }
    if (route.name === "reset") {
        return hasSession ? {} : { redirect: "#/forgot" };
    }
    if (OPEN.has(route.name) || hasSession) return {};
    return { redirect: "#/login", saveReturnTo: hash };
}
