// Supabase Auth·DB 오류를 사용자에게 보여줄 한글 문장으로 바꾼다.

const FALLBACK = "Something went wrong. Please try again in a moment.";

const EXACT = {
    "Invalid login credentials": "Wrong email or password.",
    "Email not confirmed": "Your email isn't verified yet. Check your inbox for the verification email.",
    "User already registered": "This email is already registered. Sign in or reset your password.",
    "New password should be different from the old password.": "Choose a password different from your old one.",
    "Email rate limit exceeded": "Too many emails requested. Please try again later.",
    // DB(RPC·트리거)에서 던지는 키 – supabase/migrations 참고
    not_authenticated: "Please sign in again.",
    not_member: "You're not a member of this group.",
    not_admin: "Only admins can do this.",
    last_admin: "A group needs at least one admin. Make another member an admin first.",
    dday_limit: "You can add up to 3 D-days.",
    invalid_invite_code: "That invite code isn't valid. Ask an admin for a new link.",
    invalid_nickname: "Nicknames must be 1–20 characters.",
    invalid_target: "Couldn't find that member.",
};

const PATTERNS = [
    [/^Password should be at least (\d+) characters/, m => `Password must be at least ${m[1]} characters.`],
    [/only request this after (\d+) seconds/, m => `Please try again in ${m[1]} seconds.`],
    [/invalid format|Unable to validate email/i, () => "That email address doesn't look right."],
    [/row-level security|permission denied/i, () => "You don't have permission to change this."],
    [/Failed to fetch|NetworkError|Load failed/i, () => "Check your internet connection."],
];

export function errorMessage(error) {
    if (!error) return FALLBACK;
    if (error.userMessage) return error.userMessage;
    const message = String(error.message ?? "");
    // 42501: 권한 거부, PGRST116: RLS로 걸러져 바뀐 행이 없음
    if (error.code === "42501" || error.code === "PGRST116") return "You don't have permission to change this.";
    if (EXACT[message]) return EXACT[message];
    for (const [pattern, toText] of PATTERNS) {
        const match = message.match(pattern);
        if (match) return toText(match);
    }
    return message ? `${FALLBACK} (${message})` : FALLBACK;
}
