// 구글 공식 로그인 버튼(Google Identity Services) 스크립트를 불러온다.
// 이 버튼을 쓰면 구글 동의 화면에 Supabase 주소 대신 우리 사이트 주소가 보인다.

const SCRIPT_URL = "https://accounts.google.com/gsi/client";
const TIMEOUT_MS = 5000;

let loading = null;

/** google.accounts.id 를 돌려준다. 못 불러오면 null */
export function loadGoogleIdentity() {
    if (globalThis.google?.accounts?.id) return Promise.resolve(globalThis.google.accounts.id);
    if (!loading) {
        loading = new Promise(resolve => {
            const script = document.createElement("script");
            script.src = SCRIPT_URL;
            script.async = true;
            const timer = setTimeout(() => resolve(null), TIMEOUT_MS);
            script.onload = () => { clearTimeout(timer); resolve(globalThis.google?.accounts?.id ?? null); };
            script.onerror = () => { clearTimeout(timer); resolve(null); };
            document.head.append(script);
        }).then(api => {
            if (!api) loading = null; // 다음에 다시 시도할 수 있게
            return api;
        });
    }
    return loading;
}
