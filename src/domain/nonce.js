// 구글 버튼 로그인용 nonce: 원본(raw)은 Supabase로, SHA-256 16진수 값(hashed)은 구글로 보낸다.
// 구글이 돌려준 토큰 안의 nonce와 Supabase가 원본을 해시한 값이 같아야 로그인이 된다.

const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

export async function sha256Hex(text) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return toHex(new Uint8Array(digest));
}

export async function createNonce() {
    const raw = toHex(crypto.getRandomValues(new Uint8Array(16)));
    return { raw, hashed: await sha256Hex(raw) };
}
