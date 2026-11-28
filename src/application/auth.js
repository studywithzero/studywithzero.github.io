import { supabase } from "../infrastructure/supabase-client.js";
import { returnTo } from "./return-to.js";

// 메일·구글 로그인 후 돌아올 주소 (예: https://studywithzero.github.io/#/groups)
export function appUrl(hash) {
    return `${window.location.origin}${import.meta.env.BASE_URL}${hash}`;
}

// 로그인 후 돌아갈 곳: 기억해 둔 주소(초대 링크 등)가 있으면 그곳, 없으면 그룹 목록
const afterLogin = () => appUrl(returnTo.get() ?? "#/groups");

async function call(promise) {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
}

export const getSession = async () => (await call(supabase.auth.getSession())).session;

export const signIn = (email, password) =>
    call(supabase.auth.signInWithPassword({ email, password }));

export const signUp = (email, password) =>
    call(supabase.auth.signUp({ email, password, options: { emailRedirectTo: afterLogin() } }));

export const resendSignupEmail = email =>
    call(supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: afterLogin() } }));

export const sendPasswordReset = email =>
    call(supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl("#/reset") }));

export const updatePassword = password => call(supabase.auth.updateUser({ password }));

export const signInWithGoogle = () =>
    call(supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: afterLogin() } }));

// 구글 버튼 방식 로그인: 원본 nonce를 Supabase로 보내 구글이 준 토큰과 맞춰 본다 (domain/nonce.js)
export const signInWithGoogleIdToken = (token, rawNonce) =>
    call(supabase.auth.signInWithIdToken({ provider: "google", token, nonce: rawNonce }));

export const googleClientId = () => import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

// 그룹 칩 순서는 계정 정보에 저장해 다른 기기에서도 같게 보인다
export const savedGroupOrder = user => user?.user_metadata?.group_order ?? [];
export const saveGroupOrder = groupIds => call(supabase.auth.updateUser({ data: { group_order: groupIds } }));

export const signOut = () => call(supabase.auth.signOut());

export async function deleteAccount() {
    await call(supabase.rpc("delete_my_account"));
    // 서버에서 계정이 지워졌으므로 이 기기의 세션만 정리
    await supabase.auth.signOut({ scope: "local" });
}

export const onAuthChange = callback => supabase.auth.onAuthStateChange(callback);

// 이메일+비밀번호로 가입한 계정인지 (구글 전용 계정은 비밀번호 변경 불가)
export const hasPasswordLogin = user =>
    (user?.identities ?? []).some(identity => identity.provider === "email");
